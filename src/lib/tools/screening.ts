export interface ScreeningInput {
  age: number;
  higherRisk?: boolean;
}

export interface ScreeningItem {
  name: string;
  recommendation: string;
  sourceTitle: string;
  sourceUrl: string;
}

export interface ScreeningResult {
  ok: true;
  age: number;
  items: ScreeningItem[];
  notes: string[];
}

export interface ScreeningError {
  ok: false;
  error: string;
}

export function lookupScreening(input: ScreeningInput): ScreeningResult | ScreeningError {
  const age = Number(input.age);
  if (!Number.isFinite(age) || age < 12 || age > 100) {
    return { ok: false, error: "Enter an age between 12 and 100." };
  }

  const items: ScreeningItem[] = [];

  if (age < 21) {
    items.push({
      name: "Cervical cancer screening",
      recommendation:
        "CDC says cervical cancer screening with a Pap test starts at age 21. Before 21, screening is not routinely recommended for average-risk people.",
      sourceTitle: "Screening for Cervical Cancer",
      sourceUrl: "https://www.cdc.gov/cervical-cancer/screening/index.html",
    });
  } else if (age <= 29) {
    items.push({
      name: "Cervical cancer screening",
      recommendation:
        "CDC: start Pap tests at age 21. If the result is normal, a clinician may say the next Pap test can wait three years.",
      sourceTitle: "Screening for Cervical Cancer",
      sourceUrl: "https://www.cdc.gov/cervical-cancer/screening/index.html",
    });
  } else if (age <= 65) {
    items.push({
      name: "Cervical cancer screening",
      recommendation:
        "CDC: from ages 30 to 65, talk with a clinician about an HPV test alone, an HPV test with a Pap test, or a Pap test alone. After normal results, the next test may be in 3 to 5 years depending on the test.",
      sourceTitle: "Screening for Cervical Cancer",
      sourceUrl: "https://www.cdc.gov/cervical-cancer/screening/index.html",
    });
  } else {
    items.push({
      name: "Cervical cancer screening",
      recommendation:
        "CDC: after age 65, a clinician may say screening can stop if recent tests were normal and there is no history of cervical precancer. This depends on personal history.",
      sourceTitle: "Screening for Cervical Cancer",
      sourceUrl: "https://www.cdc.gov/cervical-cancer/screening/index.html",
    });
  }

  if (age < 40) {
    items.push({
      name: "Breast cancer screening",
      recommendation:
        "CDC, citing the U.S. Preventive Services Task Force, recommends mammograms every 2 years for women ages 40 to 74 at average risk. Before 40, screening depends on personal and family history. Report breast changes to a clinician.",
      sourceTitle: "Screening for Breast Cancer",
      sourceUrl: "https://www.cdc.gov/breast-cancer/screening/index.html",
    });
  } else if (age <= 74) {
    items.push({
      name: "Breast cancer screening",
      recommendation:
        "CDC: the U.S. Preventive Services Task Force recommends that women ages 40 to 74 at average risk get a mammogram every 2 years. People at higher risk may need a different plan.",
      sourceTitle: "Screening for Breast Cancer",
      sourceUrl: "https://www.cdc.gov/breast-cancer/screening/index.html",
    });
  } else {
    items.push({
      name: "Breast cancer screening",
      recommendation:
        "The Task Force recommendation cited by CDC covers ages 40 to 74. After 74, whether to continue mammograms is a decision to make with a clinician.",
      sourceTitle: "Screening for Breast Cancer",
      sourceUrl: "https://www.cdc.gov/breast-cancer/screening/index.html",
    });
  }

  if (age >= 65) {
    items.push({
      name: "Bone health",
      recommendation:
        "Bone density testing is commonly discussed for women 65 and older, and earlier when risk factors are present. Ask a clinician whether a bone density test is right for you. MedlinePlus and the Office on Women's Health describe osteoporosis risk and prevention.",
      sourceTitle: "Osteoporosis",
      sourceUrl: "https://medlineplus.gov/osteoporosis.html",
    });
  } else {
    items.push({
      name: "Bone health",
      recommendation:
        "Routine bone density screening is generally aimed at older adults, especially women 65 and older, but earlier testing may be considered with risk factors such as fracture history, long-term steroid use, or early menopause. This tool cannot assess personal risk.",
      sourceTitle: "Bone Density",
      sourceUrl: "https://medlineplus.gov/bonedensity.html",
    });
  }

  const notes = [
    "These are population screening notes from public CDC and NIH pages, not a personal screening order.",
    "Guidelines change, and pregnancy, symptoms, abnormal prior tests, and family history can change the plan.",
  ];
  if (input.higherRisk) {
    notes.unshift(
      "You marked a higher-risk history. Average-risk schedules may not apply. Ask a clinician about an earlier or different screening plan.",
    );
  }

  return { ok: true, age, items, notes };
}
