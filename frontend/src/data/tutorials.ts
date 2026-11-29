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
        rule: "Exact spelling of your name (matching Aadhaar), birth date, active 10-digit mobile number, email ID, and Manipur residential address.",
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
    title: "1. Enter Your Name, Birth Date & Parents' Names",
    summary:
      "Write your full legal name and family details exactly as printed on your Aadhaar Card or official school certificate.",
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
        name: "Father's Name & Mother's Name",
        required: true,
        rule: "Minimum 2 characters each.",
        example: "Tomba Singh / Ibemhal Devi",
      },
    ],
    commonMistakes: [
      "Using short nicknames or initials that do not match your Aadhaar or certificates.",
      "Leaving the current year selected in the Date of Birth picker — scroll or tap the year selector to pick your actual birth year.",
    ],
    tip: "Your Date of Birth entered here automatically fills into your future applications.",
  },
  {
    id: "signup-contact",
    targetId: "signup-section-contact",
    badge: "Step 3 of 5 • Login Credentials",
    title: "2. Add Your 10-Digit Phone, Email & Password",
    summary:
      "Your 10-digit mobile number and password will be used every time you sign in or check application status.",
    fields: [
      {
        name: "Phone Number",
        required: true,
        rule: "Exactly 10 digits only (numbers 0–9). Cannot be shared with another account.",
        example: "9876543210",
      },
      {
        name: "Email Address",
        required: true,
        rule: "Valid email format containing '@' and domain.",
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
    badge: "Step 1 of 6 • Trade Selection",
    title: "Choose Your Skill Training Trade",
    summary:
      "Start Form Step 1 by choosing the handloom or handicraft course you want to learn. The dropdown automatically shows which trades are open or already applied.",
    fields: [
      {
        name: "Select Training Trade",
        required: true,
        rule: "Must choose an open trade where you do not already have a Pending or Approved application.",
        example: "Loin Loom Weaver (LLW-04)",
      },
      {
        name: "Reapplication Rule",
        required: false,
        rule: "If a past application for a trade was Rejected, you are allowed to submit a new application for that same trade.",
      },
    ],
    commonMistakes: [
      "Trying to submit a duplicate application for a trade marked 'Already Applied (Pending)' or 'Already Approved'.",
      "Trying to select a trade marked 'Admissions Closed' (quota full).",
    ],
  },
  {
    id: "apply-personal",
    targetId: "apply-personal-identity",
    fallbackTargetId: "apply-stepper-1",
    associatedFormStep: 1,
    badge: "Step 2 of 6 • Personal Details",
    title: "Verify Personal, Category & Address Details",
    summary:
      "Fields from your signup profile fill in automatically. Check each starred (*) box carefully before tapping 'Continue'.",
    fields: [
      {
        name: "Full Name & Father's / Guardian's Name",
        required: true,
        rule: "Required. Name must match your Aadhaar Card and certificates.",
      },
      {
        name: "Date of Birth",
        required: true,
        rule: "Required calendar date (eligibility age under notice norms is 14–45 years).",
      },
      {
        name: "Social Category",
        required: true,
        rule: "Select ST, SC, OBC, or Minority / Other. (General category is not eligible under this quota.)",
      },
      {
        name: "District (Manipur) & Full Home Address",
        required: true,
        rule: "Select one Manipur district and enter your complete residential address with PIN code.",
      },
      {
        name: "Contact / Alt Mobile & Email",
        required: false,
        rule: "Optional contact fields; enter 10 digits if providing a mobile number.",
      },
    ],
    commonMistakes: [
      "Leaving District unselected or Date of Birth blank.",
      "Writing a different spelling of your name than what appears on your Aadhaar and school certificate.",
    ],
    tip: "Tap 'Continue' at the bottom of Step 1 to advance to Step 2.",
  },
  {
    id: "apply-edu-bank",
    targetId: "apply-edu-bank-section",
    fallbackTargetId: "apply-stepper-2",
    associatedFormStep: 2,
    badge: "Step 3 of 6 • Form Step 2",
    title: "Education, Govt ID & Stipend Bank Details",
    summary:
      "On Form Step 2, pick your education level and craft experience. Adding your Aadhaar-linked bank passbook details ensures smooth monthly stipend transfer after admission.",
    fields: [
      {
        name: "Highest Education Level & Craft Experience",
        required: true,
        rule: "Select your highest passed class (Below Class 8 up to Graduate) and prior weaving/craft experience.",
      },
      {
        name: "ID Type & Last 4 Digits of ID",
        required: false,
        rule: "Optional — enter ONLY the final 4 digits of your Aadhaar/Voter ID/PAN.",
        example: "4321",
      },
      {
        name: "Bank Account Holder, Bank Name & Account Number",
        required: false,
        rule: "Optional on this step, strongly recommended from your Aadhaar-linked bank passbook.",
      },
      {
        name: "IFSC Code",
        required: false,
        rule: "If entered, must be a valid 11-character IFSC code (4 letters + 0 + 6 digits/letters).",
        example: "SBIN0000123",
      },
    ],
    commonMistakes: [
      "Typing all 12 Aadhaar digits instead of ONLY the last 4 digits.",
      "Entering the letter 'O' instead of zero '0' as the 5th character in the 11-character IFSC code.",
      "Leaving out the branch name or typing an account belonging to someone else.",
    ],
  },
  {
    id: "apply-docs-mandatory",
    targetId: "apply-docs-mandatory",
    fallbackTargetId: "apply-stepper-3",
    associatedFormStep: 3,
    badge: "Step 4 of 6 • Mandatory Documents",
    title: "Upload All 5 Required Documents (Below 5 MB Each)",
    summary:
      "On Form Step 3, you must upload all 5 starred (*) files. Wait until each box turns green and says 'Uploaded' before clicking Review.",
    fields: [
      {
        name: "1. Passport-Size Photograph",
        required: true,
        rule: "Clear recent front-facing photo (JPG, PNG, WEBP, or PDF, strictly under 5 MB).",
      },
      {
        name: "2. Aadhaar Card",
        required: true,
        rule: "Readable copy of your Aadhaar card (strictly under 5 MB).",
      },
      {
        name: "3. Address Proof",
        required: true,
        rule: "Clear copy showing your residential address (strictly under 5 MB).",
      },
      {
        name: "4. Education Certificate",
        required: true,
        rule: "School certificate or mark sheet per trade norms (strictly under 5 MB).",
      },
      {
        name: "5. ST / Minority Certificate",
        required: true,
        rule: "Valid community / ST / SC / OBC / minority certificate (strictly under 5 MB).",
      },
    ],
    commonMistakes: [
      "Uploading phone photos larger than 5 MB (reduce image resolution or scan as a small PDF if upload fails).",
      "Uploading unsupported formats — only JPG, PNG, WEBP images or PDF files are accepted.",
      "Forgetting one of the 5 mandatory files or submitting blurry/dark photos where text cannot be read.",
    ],
    tip: "Tap the Eye icon next to any uploaded file to preview and check clarity.",
  },
  {
    id: "apply-docs-optional",
    targetId: "apply-docs-optional",
    fallbackTargetId: "apply-stepper-3",
    associatedFormStep: 3,
    badge: "Step 5 of 6 • Optional Uploads",
    title: "Attach Bank Passbook, Signature & Extra Docs",
    summary:
      "These supporting files help reviewers verify your stipend bank account and craft background faster.",
    fields: [
      {
        name: "Bank Passbook Front Page",
        required: false,
        rule: "Optional, strongly recommended if you entered bank account details in Step 2.",
      },
      {
        name: "Signature or Thumb Impression",
        required: false,
        rule: "Optional clear photo/scan on plain white paper.",
      },
      {
        name: "Any Other Document",
        required: false,
        rule: "Optional — type a short document name (e.g. 'Weaver ID Card') before uploading.",
      },
    ],
    commonMistakes: [
      "Attaching a file under 'Other Document' without typing its name in the label box above it.",
    ],
  },
  {
    id: "apply-review-submit",
    targetId: "apply-review-section",
    fallbackTargetId: "apply-stepper-4",
    associatedFormStep: 4,
    badge: "Step 6 of 6 • Review & Submit",
    title: "Verify Everything, Confirm & Save Your Registration No.",
    summary:
      "On Form Step 4, review every section carefully. Once submitted, applications become strictly view-only and cannot be edited.",
    fields: [
      {
        name: "Edit Links",
        required: false,
        rule: "Tap 'Edit' on any summary card to go back and fix a mistake before submitting.",
      },
      {
        name: "Declaration Checkbox",
        required: true,
        rule: "You must tick the green confirmation checkbox before clicking 'Submit Application'.",
      },
      {
        name: "Registration Number Receipt",
        required: true,
        rule: "Copy or note your generated Registration Number (e.g. HND-2026-...) right after submitting to use Track Status.",
      },
    ],
    commonMistakes: [
      "Tapping 'Submit Application' without ticking the declaration checkbox.",
      "Assuming you can edit details later — submitted forms are view-only for audit safety.",
      "Forgetting to copy or save your Registration Number on the receipt page.",
    ],
  },
];
