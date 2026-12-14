export interface TutorialFieldRule {
  name: string;
  required: boolean;
  rule: string;
  example?: string;
}

export interface TutorialStep {
  id: string;
  targetId: string;
  fallbackTargetId?: string;
  associatedFormStep?: number;
  badge: string;
  title: string;
  summary: string;
  fields: TutorialFieldRule[];
  commonMistakes: string[];
  tip?: string;
}

export const SIGNUP_TUTORIAL_STORAGE_KEY = "handloom_tutorial_signup_seen_v1";
export const APPLY_TUTORIAL_STORAGE_KEY = "handloom_tutorial_apply_seen_v1";

export const SIGNUP_TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "signup-overview",
    targetId: "signup-banner",
    badge: "Step 1 of 5 • Before You Start",
    title: "Welcome to Candidate Signup",
    summary:
      "Create your personal MHHDC account once to apply for PM VIKAS skill training, upload documents, and track your approval status. Keep your ID card and active mobile phone nearby.",
    fields: [
      {
        name: "What you will need",
        required: true,
        rule: "Exact spelling of your name (matching Aadhaar), Father's Name, birth date, active 10-digit mobile number, and Manipur residential address (email ID is optional).",
      },
      {
        name: "PM VIKAS Eligibility Note",
        required: false,
        rule: "Residential training seats are open for candidates aged 14–45 years from notified minority and eligible communities in Manipur.",
      },
    ],
    commonMistakes: [
      "Creating a second account when you already have one — if your phone is already registered, click 'Sign In Here' at the bottom.",
      "Using someone else's mobile number instead of one you can access regularly.",
    ],
    tip: "You can fill the form directly while this guide stays open, or tap 'Skip guide' anytime.",
  },
  {
    id: "signup-identity",
    targetId: "signup-section-identity",
    badge: "Step 2 of 5 • Identity & Family",
    title: "1. Enter Your Name, Birth Date & Father's Name",
    summary:
      "Write your full legal name and father's name exactly as printed on your Aadhaar Card or official school certificate.",
    fields: [
      {
        name: "Full Name",
        required: true,
        rule: "Minimum 2 characters (letters matching your Aadhaar / official ID).",
        example: "Thoibi Devi",
      },
      {
        name: "Date of Birth",
        required: true,
        rule: "Valid calendar date between 1940 and today. Tap the calendar field, choose Year first, then Month & Day.",
        example: "15/06/2001",
      },
      {
        name: "Father's Name",
        required: true,
        rule: "Minimum 2 characters.",
        example: "Tomba Singh",
      },
    ],
    commonMistakes: [
      "Using short nicknames or initials that do not match your Aadhaar or certificates.",
      "Leaving the current year selected in the Date of Birth picker — scroll or tap the year selector to pick your actual birth year.",
    ],
    tip: "You can optionally autofill your profile details into new applications using the 'Autofill from My Profile' button.",
  },
  {
    id: "signup-contact",
    targetId: "signup-section-contact",
    badge: "Step 3 of 5 • Login Credentials",
    title: "2. Add Your 10-Digit Phone, Optional Email & Password",
    summary:
      "Your 10-digit mobile number and password will be used every time you sign in or check application status. Email is optional.",
    fields: [
      {
        name: "Phone Number",
        required: true,
        rule: "Exactly 10 digits only (numbers 0–9). Cannot be shared with another account.",
        example: "9876543210",
      },
      {
        name: "Email Address",
        required: false,
        rule: "Optional. If provided, enter a valid email format containing '@' and domain.",
        example: "name@example.com",
      },
      {
        name: "Password",
        required: true,
        rule: "Between 8 and 72 characters. Tap the eye icon on the right to see what you typed.",
      },
    ],
    commonMistakes: [
      "Typing '+91', '0', or spaces before your 10-digit mobile number.",
      "Choosing a password shorter than 8 characters (minimum is 8 characters).",
      "Forgetting to double-check email spelling (for example typing '.con' instead of '.com').",
    ],
    tip: "Write down your mobile number and password safely so you can sign back in later.",
  },
  {
    id: "signup-address",
    targetId: "signup-section-address",
    badge: "Step 4 of 5 • Residential Address",
    title: "3. Select Your Manipur District & Home Address",
    summary:
      "Country (India) and State (Manipur) are already filled in for you. Pick your Manipur district and enter your home address.",
    fields: [
      {
        name: "Country & State",
        required: true,
        rule: "Pre-filled as India and Manipur (must not be left blank).",
      },
      {
        name: "District (Manipur)",
        required: true,
        rule: "Must select one of the 16 official Manipur districts from the dropdown.",
        example: "Imphal West",
      },
      {
        name: "Address Line 1",
        required: true,
        rule: "Enter House No., Leikai / Street, Village, or Town.",
        example: "House No. 54, Paona Bazar",
      },
      {
        name: "Address Line 2 & Line 3",
        required: false,
        rule: "Optional ward, sub-division, post office, landmark, or 6-digit PIN code.",
        example: "Imphal West PO, 795001",
      },
    ],
    commonMistakes: [
      "Forgetting to open the 'District (Manipur)' dropdown — leaving it on '-- Select District --' blocks signup.",
      "Leaving Address Line 1 blank and only typing inside Address Line 2 or 3.",
    ],
  },
  {
    id: "signup-submit",
    targetId: "signup-submit-area",
    badge: "Step 5 of 5 • Finish",
    title: "Create Your Account & Start Applying",
    summary:
      "Quickly scan your entries for any red warning messages, then tap 'Create Account & Continue'. Your account signs in automatically right away.",
    fields: [
      {
        name: "Create Account & Continue",
        required: true,
        rule: "Validates all starred (*) fields and opens your candidate portal.",
      },
    ],
    commonMistakes: [
      "Clicking submit while a red error message is still visible under a field.",
    ],
    tip: "After signing up, you can edit your profile anytime under Dashboard -> My profile.",
  },
];

export const APPLY_TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "apply-trade",
    targetId: "apply-trade-select",
    fallbackTargetId: "apply-stepper-1",
    associatedFormStep: 1,
    badge: "Step 1 of 5 • Trade Selection",
    title: "Choose Your Skill Training Trade",
    summary:
      "Start Form Step 1 by choosing the handloom or handicraft course you want to learn. The dropdown shows which trades are open or already applied.",
    fields: [
      {
        name: "Select Training Trade",
        required: true,
        rule: "Must choose an open trade. You may apply for yourself or for another candidate using your account.",
        example: "Loin Loom Weaver (LLW-04)",
      },
      {
        name: "Preference of Training (District)",
        required: true,
        rule: "Select the Manipur district where you prefer to attend training.",
        example: "Imphal West",
      },
      {
        name: "Reapplication Rule",
        required: false,
        rule: "If a past application for a candidate and trade was Rejected, you are allowed to submit a new application for that same trade.",
      },
    ],
    commonMistakes: [
      "Trying to submit a duplicate application for the exact same candidate and trade while Pending or Approved.",
      "Trying to select a trade marked 'Admissions Closed' (quota full).",
    ],
  },
  {
    id: "apply-personal",
    targetId: "apply-personal-identity",
    fallbackTargetId: "apply-stepper-1",
    associatedFormStep: 1,
    badge: "Step 2 of 5 • Personal, Address & Optional Proofs",
    title: "Enter Candidate Details (or Autofill Profile) & Address",
    summary:
      "Fields start blank so you can apply for any candidate. Click 'Autofill from My Profile' if applying for yourself. Passport Photograph, Category Certificate, and Address Proof are optional uploads (JPG/PNG/WEBP/PDF below 5 MB).",
    fields: [
      {
        name: "Full Name, Father's Name & Date of Birth",
        required: true,
        rule: "Required. Name must match Aadhaar (eligibility age 14–45 years). Use Father's Name.",
      },
      {
        name: "Passport-Size Photograph",
        required: false,
        rule: "Optional — upload a clear front-facing photograph right beside Gender (strictly under 5 MB).",
      },
      {
        name: "Social Category & Category Certificate",
        required: false,
        rule: "Pick ST, SC, OBC, or Minority / Other; uploading the certificate beside it is optional.",
      },
      {
        name: "District, Sub-Division, Village & Home Address",
        required: true,
        rule: "Select one of 16 Manipur districts, optionally enter Sub-Division and Village, and enter full home address (Address Proof upload is optional).",
      },
    ],
    commonMistakes: [
      "Forgetting to click 'Autofill from My Profile' when applying for yourself, or leaving required Father's Name / District blank.",
      "Uploading phone photos larger than 5 MB or blurry document scans.",
    ],
    tip: "Wait until any uploaded file shows a green 'Uploaded' badge before clicking Continue.",
  },
  {
    id: "apply-edu-id",
    targetId: "apply-edu-id-section",
    fallbackTargetId: "apply-stepper-2",
    associatedFormStep: 2,
    badge: "Step 3 of 5 • Education & Mandatory Aadhaar",
    title: "Select Education Level & Mandatory Aadhaar Card Upload",
    summary:
      "On Form Step 2, Education Certificate is optional. Only Aadhaar Card (last 4 digits and file upload) is mandatory among identity and document fields.",
    fields: [
      {
        name: "Highest Education Level & Education Certificate",
        required: false,
        rule: "Select your highest passed class; uploading the certificate/mark sheet is optional (strictly under 5 MB if attached).",
      },
      {
        name: "Mandatory Aadhaar Card",
        required: true,
        rule: "Mandatory — Aadhaar is the only required identity document.",
      },
      {
        name: "Last 4 Digits of Aadhaar",
        required: true,
        rule: "Mandatory — enter ONLY the final 4 digits printed on your Aadhaar Card.",
        example: "4321",
      },
      {
        name: "Aadhaar Card Upload",
        required: true,
        rule: "Mandatory — upload a clear photo or PDF of your Aadhaar Card.",
      },
    ],
    commonMistakes: [
      "Typing all 12 Aadhaar digits instead of only the last 4 digits.",
      "Forgetting to upload the mandatory Aadhaar Card copy.",
    ],
  },
  {
    id: "apply-bank-mandatory",
    targetId: "apply-bank-section",
    fallbackTargetId: "apply-stepper-2",
    associatedFormStep: 2,
    badge: "Step 4 of 5 • Stipend Bank Account",
    title: "Enter Mandatory Bank Details for Monthly Stipend",
    summary:
      "All 4 bank passbook fields are now mandatory so your monthly training stipend can be transferred smoothly without delays.",
    fields: [
      {
        name: "Account Holder Name & Bank / Branch Name",
        required: true,
        rule: "Mandatory — enter exact passbook holder name (min 2 chars), bank name, and branch.",
      },
      {
        name: "Account Number",
        required: true,
        rule: "Mandatory — 6 to 20 digits only from your bank passbook.",
        example: "30123456789",
      },
      {
        name: "IFSC Code",
        required: true,
        rule: "Mandatory — exact 11-character bank IFSC (4 letters + 0 + 6 alphanumeric characters).",
        example: "SBIN0000123",
      },
      {
        name: "Any Other Document",
        required: false,
        rule: "Optional — add a document name and upload if you want to attach extra proof such as a Weaver ID.",
      },
    ],
    commonMistakes: [
      "Entering the letter 'O' instead of zero '0' as the 5th character in the 11-character IFSC code.",
      "Leaving any bank field empty or entering someone else's account number.",
    ],
  },
  {
    id: "apply-review-submit",
    targetId: "apply-review-section",
    fallbackTargetId: "apply-stepper-3",
    associatedFormStep: 3,
    badge: "Step 5 of 5 • Review & Submit",
    title: "Verify Details, Confirm & Save Your Registration No.",
    summary:
      "On Form Step 3, verify all entered details and your mandatory Aadhaar Card upload (plus any optional documents attached). Once submitted, applications become strictly view-only.",
    fields: [
      {
        name: "Edit Links",
        required: false,
        rule: "Use Edit buttons on summary cards to jump back to Step 1 or Step 2 before submitting.",
      },
      {
        name: "Declaration Checkbox",
        required: true,
        rule: "Tick the green confirmation checkbox before tapping 'Submit Application'.",
      },
      {
        name: "Registration Number Receipt",
        required: true,
        rule: "Save or copy your Registration Number (HND-2026-...) right after submitting to check progress in Track Status.",
      },
    ],
    commonMistakes: [
      "Tapping 'Submit Application' without ticking the declaration checkbox.",
      "Assuming submitted forms can be edited later — submitted records are read-only.",
    ],
  },
];
