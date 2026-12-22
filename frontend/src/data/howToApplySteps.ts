export interface HowToApplyChecklistItem {
  label: string;
  detail: string;
  required?: boolean;
}

export interface HowToApplyStep {
  number: 1 | 2 | 3;
  id: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  description: string;
  estimatedTime: string;
  /** Primary dedicated video file for this step. */
  videoSrc: string;
  /** Optional WebVTT closed-caption track for accessibility. */
  subtitlesSrc?: string;
  /** Fallback video if the step-specific file is not yet uploaded. */
  fallbackVideoSrc: string;
  posterLabel: string;
  ctaLabel: string;
  ctaTo: string;
  checklist: HowToApplyChecklistItem[];
  tip: string;
}

export const HOW_TO_APPLY_STEPS: HowToApplyStep[] = [
  {
    number: 1,
    id: "tutorial-step-1-signup",
    shortTitle: "Sign Up",
    title: "Step 1 – Sign Up",
    subtitle: "Create your candidate account in under 2 minutes",
    description:
      "Register once using your active 10-digit mobile number. Your account lets you submit applications (for yourself or family members), upload documents, and track status anytime.",
    estimatedTime: "~2 min",
    videoSrc: "/tutorials/step-1-signup.mp4",
    subtitlesSrc: "/tutorials/step-1-signup.vtt",
    fallbackVideoSrc: "/tutorials/how-to-apply.mp4",
    posterLabel: "Account Registration Walkthrough",
    ctaLabel: "Go to Sign Up",
    ctaTo: "/register",
    checklist: [
      {
        label: "Full Name & Father's Name",
        detail: "Spell your name exactly as printed on your Aadhaar Card or official certificate.",
        required: true,
      },
      {
        label: "Date of Birth",
        detail: "Select your real birth year first, then month and day (eligible age: 14–45 years).",
        required: true,
      },
      {
        label: "10-Digit Mobile Number & Password",
        detail: "Enter digits only (no +91 or spaces) and create a password of at least 8 characters.",
        required: true,
      },
      {
        label: "Manipur District & Address",
        detail: "Choose your district from the 16 official Manipur districts and enter Address Line 1.",
        required: true,
      },
      {
        label: "Email Address",
        detail: "Optional — you can leave it blank or add one for convenience.",
        required: false,
      },
    ],
    tip: "Already registered? Skip straight to Step 2 – Login. Do not create a duplicate account with another mobile number.",
  },
  {
    number: 2,
    id: "tutorial-step-2-login",
    shortTitle: "Login",
    title: "Step 2 – Login",
    subtitle: "Sign in securely with your registered mobile number",
    description:
      "Use the 10-digit mobile number and password from Step 1 to enter your candidate portal. From the dashboard you can start new applications and check live approval updates.",
    estimatedTime: "~1 min",
    videoSrc: "/tutorials/step-2-login.mp4",
    subtitlesSrc: "/tutorials/step-2-login.vtt",
    fallbackVideoSrc: "/tutorials/how-to-apply.mp4",
    posterLabel: "Portal Login Walkthrough",
    ctaLabel: "Go to Login",
    ctaTo: "/login",
    checklist: [
      {
        label: "Registered Mobile Number",
        detail: "Type the exact 10-digit phone number used during Sign Up.",
        required: true,
      },
      {
        label: "Account Password",
        detail: "Use the eye icon to double-check your spelling before clicking Sign In.",
        required: true,
      },
      {
        label: "Forgot Password Recovery",
        detail: "If you forget your password, click 'Forgot Password' on the login screen to reset it.",
        required: false,
      },
      {
        label: "30-Minute Session Protection",
        detail: "For your safety, your session automatically locks after 30 minutes of inactivity.",
        required: false,
      },
    ],
    tip: "Once signed in, your submitted applications appear right below 'Start a new application' so you can monitor status changes live.",
  },
  {
    number: 3,
    id: "tutorial-step-3-apply",
    shortTitle: "Apply",
    title: "Step 3 – Apply",
    subtitle: "Complete and submit your training application",
    description:
      "Select your preferred trade and training district, enter candidate details (or tap 'Autofill from My Profile'), upload your Aadhaar Card, and add bank details for monthly stipend transfers.",
    estimatedTime: "~5 min",
    videoSrc: "/tutorials/step-3-apply.mp4",
    subtitlesSrc: "/tutorials/step-3-apply.vtt",
    fallbackVideoSrc: "/tutorials/how-to-apply.mp4",
    posterLabel: "Full Application Submission Walkthrough",
    ctaLabel: "Start Application Now",
    ctaTo: "/apply",
    checklist: [
      {
        label: "Trade & Training District",
        detail: "Pick your artisan category and your preferred Manipur district for training.",
        required: true,
      },
      {
        label: "Candidate & Location Details",
        detail: "Enter details manually (great when applying for others) or use 'Autofill from My Profile'. Select District → Sub-Division → Village.",
        required: true,
      },
      {
        label: "Aadhaar Card (Only Mandatory ID)",
        detail: "Enter the last 4 digits and upload a clear photo or PDF copy strictly under 5 MB.",
        required: true,
      },
      {
        label: "Bank Account for Stipend",
        detail: "Choose your bank & branch to auto-fill IFSC, then enter your account number.",
        required: true,
      },
      {
        label: "Review & Submit",
        detail: "Check all entries, tick the confirmation box, and submit. Save your Registration Number to track status.",
        required: true,
      },
    ],
    tip: "A single login account can submit applications for multiple family members or candidates — just enter each candidate's own details and Aadhaar.",
  },
];
