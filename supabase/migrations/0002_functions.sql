-- Functions. Each one is security definer with an empty search_path (so nothing it calls
-- can be hijacked), starts by revoking execute from everyone, and then grants it to exactly
-- the roles that may call it.

-- A profile row for every new user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''), split_part(coalesce(new.email, ''), '@', 1)), 100)
  );
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Is the caller an owner? Used by admin_stats only.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select is_admin from public.profiles where id = (select auth.uid())), false) $$;
revoke all on function public.is_admin() from public, anon, authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

-- The atomic quota check. Called by server code only (service_role), before any model call.
--
-- It takes one lock for the whole decision, counts, and inserts a 'reserved' usage row in
-- the same transaction, so two requests that arrive together cannot both slip under a limit.
--   p_user          the signed-in user, or null for a signed-out sample run
--   p_model         the model that will be called ('mock' costs nothing and does not count toward the global cap)
--   p_user_daily    documents per user per UTC day (null for no per-user limit)
--   p_global_daily  paid model calls per UTC day across everyone
create function public.claim_review_slot(p_user uuid, p_model text, p_user_daily integer, p_global_daily integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_resets timestamptz := (v_day + 1)::timestamp at time zone 'utc';
  v_user_used integer := 0;
  v_global_used integer;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('verbatim.claim_review_slot'));

  select count(*) into v_global_used from public.usage where day = v_day and model <> 'mock' and state in ('reserved', 'done', 'failed');
  if p_model <> 'mock' and v_global_used >= p_global_daily then
    return jsonb_build_object('ok', false, 'reason', 'global_daily', 'used', v_global_used, 'limit', p_global_daily, 'resets_at', v_resets);
  end if;

  if p_user is not null then
    select count(*) into v_user_used from public.usage where user_id = p_user and day = v_day and state in ('reserved', 'done', 'failed');
    if p_user_daily is not null and v_user_used >= p_user_daily then
      return jsonb_build_object('ok', false, 'reason', 'user_daily', 'used', v_user_used, 'limit', p_user_daily, 'resets_at', v_resets);
    end if;
  end if;

  insert into public.usage (user_id, model, state, day) values (p_user, p_model, 'reserved', v_day) returning id into v_id;
  return jsonb_build_object('ok', true, 'usage_id', v_id, 'user_used', v_user_used + 1, 'user_limit', p_user_daily, 'resets_at', v_resets);
end;
$$;
revoke all on function public.claim_review_slot(uuid, text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_review_slot(uuid, text, integer, integer) to service_role;

-- A read-only view of one shared review, for anyone holding a valid token. Returns null for
-- a token that does not exist, is revoked, or has expired, and returns no user id. It never
-- returns the page text, thrown-out quotes or explanations of thrown-out answers.
create function public.shared_review(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_link public.share_links%rowtype;
  v_review public.reviews%rowtype;
  v_owner text;
  v_docs jsonb;
begin
  if p_token is null or char_length(p_token) < 32 then return null; end if;
  select * into v_link from public.share_links where token = p_token and revoked_at is null and (expires_at is null or expires_at > now());
  if not found then return null; end if;
  select * into v_review from public.reviews where id = v_link.review_id;
  if not found then return null; end if;
  if v_link.show_owner then select display_name into v_owner from public.profiles where id = v_link.user_id; end if;

  select coalesce(jsonb_agg(d order by d.created_at), '[]'::jsonb) into v_docs from (
    select doc.id, doc.file_name, doc.page_count, doc.created_at,
      (v_link.include_pdf and doc.storage_path is not null) as has_pdf,
      (select coalesce(jsonb_agg(jsonb_build_object(
          'item_id', a.item_id,
          'status', a.status,
          'quotes', a.quotes,
          'explanation', case when a.status = 'unsupported' then '' else a.explanation end,
          'readout', a.readout) order by a.created_at), '[]'::jsonb)
         from public.answers a where a.document_id = doc.id) as answers
    from public.documents doc where doc.review_id = v_review.id and doc.status = 'done'
  ) d;

  return jsonb_build_object(
    'title', v_review.title,
    'checklist', v_review.checklist,
    'created_at', v_review.created_at,
    'owner', v_owner,
    'include_pdf', v_link.include_pdf,
    'documents', v_docs);
end;
$$;
revoke all on function public.shared_review(text) from public, anon, authenticated, service_role;
grant execute on function public.shared_review(text) to anon, authenticated, service_role;

-- Owner totals, aggregates only. Refuses anyone who is not an admin.
create function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_series jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(s order by s.day), '[]'::jsonb) into v_series from (
    select u.day, count(*)::int as calls, coalesce(sum(u.cost_usd), 0)::float8 as cost_usd
    from public.usage u where u.day >= (now() at time zone 'utc')::date - 29 and u.model <> 'mock' group by u.day
  ) s;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'reviews', (select count(*) from public.reviews),
    'documents', (select count(*) from public.documents),
    'model_calls', (select count(*) from public.usage where model <> 'mock' and state in ('done', 'failed')),
    'total_cost_usd', (select coalesce(sum(cost_usd), 0)::float8 from public.usage where model <> 'mock'),
    'documents_billed', (select count(*) from public.usage where model <> 'mock' and state = 'done'),
    'series', v_series);
end;
$$;
revoke all on function public.admin_stats() from public, anon, authenticated, service_role;
grant execute on function public.admin_stats() to authenticated, service_role;
