import type { Checklist } from "./types";

// Ready-made checklists. Users can edit any of them or write their own.
// The contracts questions map to labels in the public CUAD dataset, which is
// what the evaluation script scores against.

export const TEMPLATES: Checklist[] = [
  {
    id: "contracts",
    name: "Contracts",
    description: "Key business terms in a commercial agreement.",
    items: [
      { id: "governing_law", question: "Which state's or country's law governs the contract?", cuadCategory: "Governing Law" },
      { id: "expiration", question: "When does the initial term end or how long does it last?", cuadCategory: "Expiration Date" },
      { id: "renewal", question: "Does the contract renew automatically, and for how long?", cuadCategory: "Renewal Term" },
      { id: "renewal_notice", question: "How much notice is needed to stop the contract from renewing?", cuadCategory: "Notice Period To Terminate Renewal" },
      { id: "termination_convenience", question: "Can a party end the contract without cause (for convenience)?", cuadCategory: "Termination For Convenience" },
      { id: "non_compete", question: "Is there a non-compete restriction?", cuadCategory: "Non-Compete" },
      { id: "exclusivity", question: "Is there an exclusivity requirement?", cuadCategory: "Exclusivity" },
      { id: "anti_assignment", question: "Is consent needed to assign the contract to someone else?", cuadCategory: "Anti-Assignment" },
      { id: "liability_cap", question: "Is liability capped, and at what amount?", cuadCategory: "Cap On Liability" },
      { id: "ip_assignment", question: "Does one party assign intellectual property to the other?", cuadCategory: "Ip Ownership Assignment" },
      { id: "audit_rights", question: "Does a party have the right to audit the other's books or records?", cuadCategory: "Audit Rights" },
      { id: "insurance", question: "Is a party required to carry insurance?", cuadCategory: "Insurance" },
    ],
  },
  {
    id: "privacy",
    name: "Privacy policies",
    description: "What a service does with your personal data.",
    items: [
      { id: "sells_data", question: "Does the company sell or share personal data with third parties for advertising?" },
      { id: "data_collected", question: "What kinds of personal data are collected?" },
      { id: "retention", question: "How long is personal data kept?" },
      { id: "deletion", question: "Can users delete their data, and how?" },
      { id: "opt_out", question: "Can users opt out of tracking or targeted ads?" },
      { id: "children", question: "What does the policy say about children's data?" },
      { id: "policy_changes", question: "How are users told about changes to the policy?" },
    ],
  },
  {
    id: "ml_papers",
    name: "ML research papers",
    description: "Screens a paper for its data, code, validation, evaluation, compute and limits.",
    items: [
      { id: "dataset", question: "What data was used (name, source and size)?" },
      { id: "data_available", question: "Is the data publicly available, or is there a data availability statement?", guidance: "Answer found only if the paper says where the data can be obtained or why it cannot be shared." },
      { id: "code_available", question: "Is the code or a trained model released, and where?", guidance: "Answer found only if the paper says the code or model is available, not just that a method was implemented." },
      {
        id: "split_unit",
        question: "How were the data split into train, validation and test sets, and by what unit (subject, group, time or random sample)?",
        guidance: "Only answer found if the paper states the split. A random split of segments counts as by segment.",
      },
      { id: "preprocessing_before_split", question: "Was scaling, feature selection, or oversampling done before the train/test split?" },
      { id: "hyperparameter_selection", question: "How were hyperparameters chosen, and on which data?", guidance: "Look for tuning on a validation set versus on the test set." },
      { id: "cross_validation", question: "What cross-validation scheme was used?" },
      { id: "external_validation", question: "Was the model tested on an external or independent dataset?" },
      { id: "evaluation", question: "Which metrics and baselines were used to evaluate the method?" },
      { id: "variability", question: "Does the paper report variability across runs, such as several random seeds, standard deviations or confidence intervals?" },
      { id: "compute", question: "What hardware and training time or compute budget does the paper report?" },
      { id: "limitations", question: "Does the paper state its own limitations, and what are they?" },
    ],
  },
  {
    id: "leases",
    name: "Leases",
    description: "Terms to check before signing an apartment lease.",
    items: [
      { id: "rent", question: "What is the monthly rent and when is it due?" },
      { id: "security_deposit", question: "How much is the security deposit and when is it returned?" },
      { id: "lease_term", question: "When does the lease start and end?" },
      { id: "early_termination", question: "Can the tenant end the lease early, and what does it cost?" },
      { id: "late_fees", question: "What late fees apply?" },
      { id: "subletting", question: "Is subletting allowed?" },
      { id: "repairs", question: "Who is responsible for repairs?" },
    ],
  },
];

export function getTemplate(id: string): Checklist | undefined {
  return TEMPLATES.find((t) => t.id === id);
}
