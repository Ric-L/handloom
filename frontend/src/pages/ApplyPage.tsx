import React, { useState, useEffect, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCategories, submitApplication, getCurrentUser } from "../api";
import { MANIPUR_DISTRICTS } from "../lib/constants";
import { getSubDivisionsForDistrict, getVillagesForSubDivision } from "../data/manipurLocations";
import FileUploadField, { type FileUploadStatus } from "../components/FileUploadField";
import CandidateWorkspaceShell from "../components/CandidateWorkspaceShell";
import DateOfBirthPicker from "../components/DateOfBirthPicker";
import GuidedTutorial from "../components/GuidedTutorial";
import { Modal, Button } from "../components/ui";
import { validateEligibleDob } from "../lib/dob";
import { APPLY_TUTORIAL_STEPS, APPLY_TUTORIAL_STORAGE_KEY } from "../data/tutorials";
import manipurBanksData from "../data/manipurBanks.json";
import type { User } from "../types";
import {
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Copy,
  Check,
  Edit3,
  PhoneCall,
  HelpCircle,
  UserCheck,
  Eraser,
  PlusCircle,
} from "lucide-react";

type ManipurBankEntry = {
  bank: string;
  branch: string;
  district: string;
  ifsc: string;
};

const MANIPUR_BANKS = manipurBanksData as ManipurBankEntry[];
const OTHER_BANK_OPTION = "__OTHER__";
const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const STEPS = [
  { id: 1, title: "Personal, course & address details", short: "Personal & course" },
  { id: 2, title: "Education, ID & stipend bank details", short: "Education, ID & bank" },
  { id: 3, title: "Review & submit", short: "Review & submit" },
];

const SOCIAL_CERT_LABELS: Record<string, string> = {
  ST: "ST Certificate",
  OBC: "OBC Certificate",
  SC: "SC Certificate",
  OTHER: "Minority / Community Certificate",
};

const QUAL_LABELS: Record<string, string> = {
  NO_FORMAL: "No Formal Schooling",
  CLASS_V: "Class 5 Pass",
  BELOW_VIII: "Below Class 8",
  CLASS_VIII: "Class 8 Pass",
  CLASS_X: "Class 10 Pass",
  CLASS_XII: "Class 12 Pass",
  GRADUATE: "Graduate or Higher",
  OTHER: "Other",
};

const FIELD_ALIASES: Record<string, string> = {
  father_name: "guardian_name",
  mobile_number: "alt_mobile",
  "documents.id_proof": "id_proof",
};

const STEP_BY_FIELD: Record<string, 1 | 2 | 3> = {
  category_id: 1,
  preferred_training_district: 1,
  full_name: 1,
  guardian_name: 1,
  dob: 1,
  gender: 1,
  social_category: 1,
  district: 1,
  sub_division: 1,
  village: 1,
  alt_mobile: 1,
  email: 1,
  address_full: 1,
  highest_qual: 2,
  gov_id_type: 2,
  gov_id_last4: 2,
  id_proof: 2,
  bank_holder_name: 2,
  bank_select: 2,
  bank_branch_select: 2,
  bank_name_branch: 2,
  account_number: 2,
  ifsc_code: 2,
  confirmed_review: 3,
};

const ORDERED_FIELDS = [
  "category_id",
  "preferred_training_district",
  "full_name",
  "guardian_name",
  "dob",
  "gender",
  "social_category",
  "district",
  "sub_division",
  "village",
  "alt_mobile",
  "email",
  "address_full",
  "highest_qual",
  "gov_id_type",
  "gov_id_last4",
  "id_proof",
  "bank_holder_name",
  "bank_select",
  "bank_branch_select",
  "bank_name_branch",
  "account_number",
  "ifsc_code",
  "confirmed_review",
] as const;

export default function ApplyPage() {
  const [params] = useSearchParams();
  const qc = useQueryClient();

  const initialCatParam = params.get("category") || "";

  const { data: categories, isLoading: isCategoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  const [profileUser, setProfileUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem("user");
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [autofillNotice, setAutofillNotice] = useState<string | null>(null);

  const [step, setStep] = useState(1);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(APPLY_TUTORIAL_STORAGE_KEY);
    } catch {
      return true;
    }
  });
  const [tutorialMinimized, setTutorialMinimized] = useState(false);

  // Step 1: Course & Personal (strictly blank by default — no auto-fill on mount)
  const [selectedRoleId, setSelectedRoleId] = useState<number | string>(initialCatParam);
  const [preferredTrainingDistrict, setPreferredTrainingDistrict] = useState("");
  const [fullName, setFullName] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("MALE");
  const [socialCategory, setSocialCategory] = useState("ST");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [district, setDistrict] = useState("");
  const [subDivision, setSubDivision] = useState("");
  const [useCustomSubDivision, setUseCustomSubDivision] = useState(false);
  const [village, setVillage] = useState("");
  const [useCustomVillage, setUseCustomVillage] = useState(false);
  const [permanentAddress, setPermanentAddress] = useState("");

  // Step 2: Education, Mandatory Aadhaar & Bank
  const [highestQual, setHighestQual] = useState("CLASS_X");
  const [experience, setExperience] = useState("None");
  const govIdType = "Aadhaar";
  const [govIdLast4, setGovIdLast4] = useState("");
  const [dupWarning, setDupWarning] = useState<{
    message: string;
    reason?: string;
    matches: Array<{ reason: string; same_account: boolean; registration_no?: string; full_name?: string; status?: string; submitted_at?: string }>;
  } | null>(null);
  const [dupAckChecked, setDupAckChecked] = useState(false);
  const [bankHolderName, setBankHolderName] = useState("");
  const [selectedBank, setSelectedBank] = useState("");
  const [selectedBranchIfsc, setSelectedBranchIfsc] = useState("");
  const [bankNameBranch, setBankNameBranch] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");

  const uniqueBanks = React.useMemo(
    () => Array.from(new Set(MANIPUR_BANKS.map((b) => b.bank))),
    []
  );

  const branchesForSelectedBank = React.useMemo(
    () =>
      selectedBank && selectedBank !== OTHER_BANK_OPTION
        ? MANIPUR_BANKS.filter((b) => b.bank === selectedBank)
        : [],
    [selectedBank]
  );

  // Documents (only documents.id_proof / Aadhaar Card is mandatory)
  const [photographUrl, setPhotographUrl] = useState("");
  const [documents, setDocuments] = useState<Record<string, string>>({});
  const [otherDocLabel, setOtherDocLabel] = useState("");
  const [uploadStates, setUploadStates] = useState<Record<string, FileUploadStatus>>({});

  const setUploadState = (key: string, status: FileUploadStatus) => {
    setUploadStates((prev) => ({ ...prev, [key]: status }));
  };

  const hasUploadingFiles = Object.values(uploadStates).some((s) => s === "uploading");
  const hasFailedUploads = Object.values(uploadStates).some((s) => s === "error");
  const allMandatoryDocsUploaded = Boolean(documents.id_proof);

  // Step 3: Declaration & Submit
  const [confirmedReview, setConfirmedReview] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [isDuplicateError, setIsDuplicateError] = useState(false);
  const [copiedReg, setCopiedReg] = useState(false);

  const normalizeDOB = (raw?: string | null) => {
    const clean = (raw || "").trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : "";
  };

  const clearFieldError = (...keys: string[]) => {
    setFieldErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of keys) {
        if (next[k]) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  // Load current user profile in background ONLY for on-demand autofill button
  useEffect(() => {
    getCurrentUser()
      .then((res) => {
        if (res?.user) {
          setProfileUser(res.user);
          localStorage.setItem("user", JSON.stringify(res.user));
        }
      })
      .catch(() => {
        // ignore if offline
      });
  }, []);

  const handleAutofillFromProfile = async () => {
    setAutofillNotice(null);
    let userToUse = profileUser;
    if (!userToUse) {
      try {
        const res = await getCurrentUser();
        if (res?.user) {
          userToUse = res.user;
          setProfileUser(res.user);
          localStorage.setItem("user", JSON.stringify(res.user));
        }
      } catch {
        // fallback to localStorage if available
      }
    }
    if (!userToUse) {
      setAutofillNotice("Could not load your saved profile right now. Please enter details manually.");
      return;
    }

    const cleanDOB = normalizeDOB(userToUse.dob);
    const composedAddr = [userToUse.address_line1, userToUse.address_line2, userToUse.address_line3]
      .filter((x) => Boolean(x && x.trim()))
      .join(", ");

    setFullName(userToUse.full_name || "");
    setGuardianName(userToUse.father_name || "");
    setDob(cleanDOB);
    setEmail(userToUse.email || "");
    setMobileNumber(userToUse.mobile_number || "");
    setDistrict(userToUse.district || "");
    setSubDivision(userToUse.sub_division || "");
    setUseCustomSubDivision(false);
    setVillage(userToUse.village || "");
    setUseCustomVillage(false);
    setPermanentAddress(composedAddr);
    clearFieldError(
      "full_name",
      "guardian_name",
      "dob",
      "email",
      "alt_mobile",
      "district",
      "sub_division",
      "village",
      "address_full"
    );
    setAutofillNotice("Loaded personal and address details from your profile. Review or edit as needed.");
  };

  const handleClearCandidateFields = () => {
    setFullName("");
    setGuardianName("");
    setDob("");
    setEmail("");
    setMobileNumber("");
    setDistrict("");
    setSubDivision("");
    setUseCustomSubDivision(false);
    setVillage("");
    setUseCustomVillage(false);
    setPermanentAddress("");
    clearFieldError(
      "full_name",
      "guardian_name",
      "dob",
      "email",
      "alt_mobile",
      "district",
      "sub_division",
      "village",
      "address_full"
    );
    setAutofillNotice("Candidate personal and address fields cleared.");
  };

  const triggerError = (msg: string, duplicate = false) => {
    setError(msg);
    setIsDuplicateError(duplicate);
    setShowErrorModal(true);
  };

  const [submittedData, setSubmittedData] = useState<{
    tradeTitle: string;
    tradeCode: string;
    id: string;
    registrationNo?: string;
  } | null>(null);

  const lastAppliedParamRef = React.useRef<string>("");
  const hasInitializedCategoryRef = React.useRef<boolean>(Boolean(initialCatParam));

  useEffect(() => {
    if (initialCatParam) {
      if (lastAppliedParamRef.current !== initialCatParam) {
        lastAppliedParamRef.current = initialCatParam;
        hasInitializedCategoryRef.current = true;
        setSelectedRoleId(initialCatParam);
      }
    } else {
      lastAppliedParamRef.current = "";
      if (!hasInitializedCategoryRef.current && categories && categories.length > 0) {
        hasInitializedCategoryRef.current = true;
        const firstAvailable = categories.find((c) => c.is_approval_open) || categories[0];
        if (firstAvailable) {
          setSelectedRoleId((prev) => prev || firstAvailable.id);
        }
      }
    }
  }, [initialCatParam, categories]);

  const selectedCategory = React.useMemo(() => {
    if (!categories || !selectedRoleId) return null;
    return categories.find((c) => String(c.id) === String(selectedRoleId));
  }, [categories, selectedRoleId]);

  const normalizeFieldKey = (rawKey: string): string => FIELD_ALIASES[rawKey] || rawKey;

  const resolveElementId = (fieldKey: string): string | null => {
    const key = normalizeFieldKey(fieldKey);
    switch (key) {
      case "category_id":
        return "course-select";
      case "preferred_training_district":
        return "pref-training-district";
      case "full_name":
        return "full-name";
      case "guardian_name":
        return "guardian-name";
      case "dob":
        return "dob";
      case "gender":
        return "gender";
      case "social_category":
        return "social-cat";
      case "district":
        return "apply-district";
      case "sub_division":
        return "sub-division";
      case "village":
        return "village";
      case "alt_mobile":
        return "alt-mobile";
      case "email":
        return "email";
      case "address_full":
        return "address";
      case "highest_qual":
        return "qual";
      case "gov_id_type":
        return "gov-id-type";
      case "gov_id_last4":
        return "gov-id-last4";
      case "id_proof":
        return "upload-trigger-id_proof";
      case "bank_holder_name":
        return "bank-holder";
      case "bank_select":
        return "bank-select";
      case "bank_branch_select":
        return "bank-branch-select";
      case "bank_name_branch":
      case "ifsc_code":
        if (selectedBank !== OTHER_BANK_OPTION) {
          return !selectedBank ? "bank-select" : "bank-branch-select";
        }
        return key === "ifsc_code" ? "ifsc" : "bank-name";
      case "account_number":
        return "acc-num";
      case "confirmed_review":
        return "apply-confirm-review";
      default:
        return null;
    }
  };

  const routeAndFocusField = (fieldKey: string) => {
    const key = normalizeFieldKey(fieldKey);
    const targetStep = STEP_BY_FIELD[key] || 1;
    const elementId = resolveElementId(key);
    if (step !== targetStep) {
      setStep(targetStep);
    }
    if (!elementId) return;
    setTimeout(() => {
      const el = document.getElementById(elementId) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
    }, 90);
  };

  const getFirstErrorEntry = (errs: Record<string, string>): [string, string] | null => {
    for (const key of ORDERED_FIELDS) {
      if (errs[key]) return [key, errs[key]];
    }
    const entries = Object.entries(errs);
    return entries.length > 0 ? entries[0] : null;
  };

  const validateStep1 = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!selectedRoleId) {
      errs.category_id = "Please select a training course before continuing.";
    } else if (selectedCategory && !selectedCategory.is_approval_open) {
      errs.category_id = "Admissions for this training course are currently closed.";
    }
    if (!preferredTrainingDistrict) {
      errs.preferred_training_district = "Please select your Preference of Training (District).";
    }
    if (fullName.trim().length < 2) {
      errs.full_name = "Please enter the candidate's full name (at least 2 characters).";
    }
    if (guardianName.trim().length < 2) {
      errs.guardian_name = "Please enter Father's Name (at least 2 characters).";
    }
    const dobErr = validateEligibleDob(dob);
    if (dobErr) {
      errs.dob = dobErr;
    }
    if (!district) {
      errs.district = "Please select the candidate's Manipur district.";
    }
    if (!subDivision.trim()) {
      errs.sub_division = "Please select or enter the candidate's Sub-Division.";
    }
    if (!village.trim()) {
      errs.village = "Please select or enter the candidate's Village.";
    }
    if (mobileNumber.trim() && !/^\d{10}$/.test(mobileNumber.trim())) {
      errs.alt_mobile = "Mobile number must be exactly 10 digits.";
    }
    if (email.trim() && !EMAIL_RE.test(email.trim())) {
      errs.email = "Please enter a valid email address.";
    }
    if (permanentAddress.trim().length < 2) {
      errs.address_full = "Please enter the full residential address.";
    }
    return errs;
  };

  const validateStep2 = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (govIdType !== "Aadhaar") {
      errs.gov_id_type = "Aadhaar Card is mandatory as the Government-issued ID.";
    }
    if (!/^[A-Za-z0-9]{4}$/.test(govIdLast4.trim())) {
      errs.gov_id_last4 = "Please enter the exact last 4 digits of the candidate's Aadhaar Card.";
    }
    if (!documents.id_proof) {
      errs.id_proof = "Please upload a clear copy of the candidate's Aadhaar Card.";
    }
    if (bankHolderName.trim().length < 2) {
      errs.bank_holder_name = "Account Holder Name is mandatory for monthly stipend transfers.";
    }
    if (selectedBank !== OTHER_BANK_OPTION) {
      if (!selectedBank) {
        errs.bank_select = "Please select a bank for stipend transfers.";
      } else if (!selectedBranchIfsc) {
        errs.bank_branch_select = "Please select the bank branch.";
      }
    }
    if (bankNameBranch.trim().length < 2) {
      errs.bank_name_branch = "Bank & Branch Name is mandatory for monthly stipend transfers.";
    }
    if (!/^\d{6,20}$/.test(accountNumber.replace(/\s+/g, "").trim())) {
      errs.account_number = "Please enter a valid Bank Account Number (6 to 20 digits).";
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.trim().toUpperCase())) {
      errs.ifsc_code = "Please enter a valid 11-character IFSC Code (e.g., SBIN0000123).";
    }
    return errs;
  };

  const goToStep = (nextStep: number) => {
    setError(null);
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNextFromStep1 = () => {
    setError(null);
    const errs = validateStep1();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      const first = getFirstErrorEntry(errs);
      if (first) {
        setError(first[1]);
        routeAndFocusField(first[0]);
      }
      return;
    }
    setFieldErrors({});
    goToStep(2);
  };

  const handleNextFromStep2 = () => {
    setError(null);
    const errs = validateStep2();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      const first = getFirstErrorEntry(errs);
      if (first) {
        setError(first[1]);
        routeAndFocusField(first[0]);
      }
      return;
    }
    setFieldErrors({});
    goToStep(3);
  };

  const handleStep3SubmitClick = () => {
    setError(null);
    if (hasUploadingFiles) {
      setError("Please wait until all document uploads finish before submitting.");
      return;
    }
    if (hasFailedUploads) {
      setError("One or more document uploads failed. Please retry or replace them before submitting.");
      return;
    }

    const s1Errs = validateStep1();
    if (Object.keys(s1Errs).length > 0) {
      setFieldErrors(s1Errs);
      const first = getFirstErrorEntry(s1Errs);
      if (first) {
        setError(first[1]);
        routeAndFocusField(first[0]);
      }
      return;
    }

    const s2Errs = validateStep2();
    if (Object.keys(s2Errs).length > 0) {
      setFieldErrors(s2Errs);
      const first = getFirstErrorEntry(s2Errs);
      if (first) {
        setError(first[1]);
        routeAndFocusField(first[0]);
      }
      return;
    }

    if (!confirmedReview) {
      const msg = "Please tick the confirmation box below to submit your application.";
      setFieldErrors({ confirmed_review: msg });
      setError(msg);
      routeAndFocusField("confirmed_review");
      return;
    }

    setFieldErrors({});
    setConfirmSubmitOpen(true);
  };

  const handleFinalSubmit = async (duplicateAcknowledged = false) => {
    if (submittingRef.current) return;
    setError(null);
    if (hasUploadingFiles) {
      triggerError("Please wait until all document uploads finish before submitting.");
      return;
    }
    if (hasFailedUploads) {
      triggerError("One or more document uploads failed. Please retry or replace them before submitting.");
      return;
    }
    if (!allMandatoryDocsUploaded) {
      setConfirmSubmitOpen(false);
      const msg = "Aadhaar Card document upload is mandatory before submitting.";
      setFieldErrors({ id_proof: msg });
      setError(msg);
      routeAndFocusField("id_proof");
      return;
    }
    if (!confirmedReview) {
      setConfirmSubmitOpen(false);
      const msg = "Please tick the confirmation box below to submit your application.";
      setFieldErrors({ confirmed_review: msg });
      setError(msg);
      routeAndFocusField("confirmed_review");
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const mergedDocs = { ...documents };
      if (photographUrl) {
        mergedDocs["photograph"] = photographUrl;
      }
      if (otherDocLabel.trim()) {
        mergedDocs["other_doc_label"] = otherDocLabel.trim();
      }

      const payload = {
        category_id: Number(selectedRoleId),
        preferred_training_district: preferredTrainingDistrict,
        full_name: fullName.trim(),
        guardian_name: guardianName.trim(),
        father_name: guardianName.trim(),
        dob,
        gender,
        alt_mobile: mobileNumber.trim(),
        email: email.trim(),
        highest_qual: highestQual,
        relevant_experience: experience !== "None" ? `${experience} experience` : undefined,
        prior_experience: {
          has_experience: experience !== "None",
          details: experience !== "None" ? `${experience} experience` : undefined,
        },
        address_full: permanentAddress.trim(),
        district,
        sub_division: subDivision.trim(),
        village: village.trim(),
        district_state_pin: district ? `${district}, Manipur` : permanentAddress.trim(),
        gov_id_type: "Aadhaar",
        gov_id_last4: govIdLast4.trim().toUpperCase(),
        social_category: socialCategory,
        bank_holder_name: bankHolderName.trim(),
        bank_name_branch: bankNameBranch.trim(),
        account_number: accountNumber.replace(/\s+/g, "").trim(),
        ifsc_code: ifscCode.trim().toUpperCase(),
        documents: mergedDocs,
        duplicate_acknowledged: duplicateAcknowledged,
      };

      const res = await submitApplication(payload);
      qc.invalidateQueries({ queryKey: ["myApplications"] });
      qc.invalidateQueries({ queryKey: ["adminMetrics"] });

      setSubmittedData({
        tradeTitle: selectedCategory?.title || "Artisan Skill Course",
        tradeCode: selectedCategory?.code || "SKILL",
        id: res.id,
        registrationNo: res.registration_no,
      });
      setConfirmSubmitOpen(false);
      setDupWarning(null);
      setDupAckChecked(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setConfirmSubmitOpen(false);
      const status = err.response?.status;
      const serverData = err.response?.data;

      if (status === 400) {
        const srvErrs: Record<string, string> = {};
        if (serverData?.errors && typeof serverData.errors === "object") {
          for (const [k, v] of Object.entries(serverData.errors)) {
            if (typeof v === "string" && v) {
              srvErrs[normalizeFieldKey(k)] = v;
            }
          }
        }
        if (serverData?.field && typeof serverData.field === "string") {
          const normKey = normalizeFieldKey(serverData.field);
          if (!srvErrs[normKey]) {
            srvErrs[normKey] = serverData?.error || "Please check this field.";
          }
        }
        if (Object.keys(srvErrs).length > 0) {
          setFieldErrors(srvErrs);
          const first = getFirstErrorEntry(srvErrs);
          const msg = serverData?.error || first?.[1] || "Please check the highlighted field.";
          setError(msg);
          if (first) {
            routeAndFocusField(first[0]);
          }
          return;
        }
        setError(serverData?.error || "Please check your form details and try again.");
        return;
      }

      if (status === 409) {
        if (serverData?.code === "POTENTIAL_DUPLICATE_WARNING") {
          setDupAckChecked(false);
          setDupWarning({
            message:
              serverData?.error ||
              "A similar active application may already exist in this category. Please confirm this is a different individual to continue.",
            reason: serverData?.reason,
            matches: Array.isArray(serverData?.matches) ? serverData.matches : [],
          });
          return;
        }
        triggerError(
          serverData?.error ||
            "This candidate already has a pending or approved application for this category. A new submission for the same candidate is only allowed if their previous application was rejected.",
          true
        );
      } else {
        triggerError(
          serverData?.error ||
            "We could not submit your application. Please check your details and try again."
        );
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleResetForAnotherApplication = () => {
    setSubmittedData(null);
    setStep(1);
    const defaultCat =
      initialCatParam ||
      categories?.find((c) => c.is_approval_open)?.id ||
      categories?.[0]?.id ||
      "";
    setSelectedRoleId(defaultCat);
    setPreferredTrainingDistrict("");
    setFullName("");
    setGuardianName("");
    setDob("");
    setGender("MALE");
    setSocialCategory("ST");
    setMobileNumber("");
    setEmail("");
    setDistrict("");
    setSubDivision("");
    setUseCustomSubDivision(false);
    setVillage("");
    setUseCustomVillage(false);
    setPermanentAddress("");
    setHighestQual("CLASS_X");
    setExperience("None");
    setGovIdLast4("");
    setBankHolderName("");
    setSelectedBank("");
    setSelectedBranchIfsc("");
    setBankNameBranch("");
    setAccountNumber("");
    setIfscCode("");
    setPhotographUrl("");
    setDocuments({});
    setOtherDocLabel("");
    setUploadStates({});
    setConfirmedReview(false);
    setConfirmSubmitOpen(false);
    setError(null);
    setFieldErrors({});
    setAutofillNotice(null);
    setShowErrorModal(false);
    setIsDuplicateError(false);
    setCopiedReg(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const getFieldCls = (errKey?: string) =>
    `w-full border rounded-lg px-4 py-2.5 text-sm text-[#3B3028] bg-[#FAF6EE] focus:bg-white focus:ring-2 focus:outline-none placeholder-[#8D7B6D] transition ${
      errKey && fieldErrors[errKey]
        ? "border-[#A9442A] focus:ring-[#A9442A]/30"
        : "border-[#D9C5A3] focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C]"
    }`;

  if (submittedData) {
    return (
      <CandidateWorkspaceShell
        title="Application submitted"
        subtitle="Your admission application is saved and queued for review."
        eyebrow="APPLICATION RECEIPT"
      >
        <div className="bg-white rounded-2xl shadow-sm border border-[#5C6B45]/40 p-6 sm:p-10 text-center space-y-6">
          <div className="w-16 h-16 bg-[#EEF2E7] text-[#5C6B45] rounded-full flex items-center justify-center mx-auto border border-[#5C6B45]/30">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="inline-block text-[11px] font-bold uppercase tracking-[0.14em] text-[#3E492D] bg-[#EEF2E7] px-3 py-1 rounded-full border border-[#5C6B45]/30">
              Application Received
            </span>
            <h2 className="font-serif text-3xl text-[#3B3028]">
              Your Application Has Been Submitted
            </h2>
            <p className="text-sm text-[#6E5D50] max-w-md mx-auto">
              Save your Registration Number below. You can use it anytime on the home page or dashboard to check your review status.
            </p>
          </div>

          {submittedData.registrationNo && (
            <div className="bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl p-5 space-y-2 max-w-md mx-auto">
              <div className="text-[11px] font-bold text-[#6E5D50] uppercase tracking-wider">
                Your Registration Number
              </div>
              <div className="flex items-center justify-center gap-2.5">
                <span className="font-mono text-lg sm:text-xl font-bold text-[#8B5E3C]">
                  {submittedData.registrationNo}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(submittedData.registrationNo!);
                    setCopiedReg(true);
                    setTimeout(() => setCopiedReg(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-white border border-[#D9C5A3] rounded-md hover:bg-[#EDE3D2] cursor-pointer text-[#3B3028]"
                >
                  {copiedReg ? <Check className="w-3.5 h-3.5 text-[#5C6B45]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedReg ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="text-xs text-[#6E5D50]">
                Trade: <strong className="text-[#3B3028]">{submittedData.tradeTitle}</strong>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={handleResetForAnotherApplication}
              className="inline-flex items-center justify-center gap-2 bg-[#5C6B45] hover:bg-[#4A5737] text-[#F5EFE3] font-semibold px-6 py-3 rounded-lg text-sm transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Submit Another Application</span>
            </button>
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center gap-2 bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold px-6 py-3 rounded-lg text-sm transition"
            >
              <span>Go to My Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 bg-[#FAF6EE] hover:bg-[#EDE3D2] border border-[#D9C5A3] text-[#3B3028] font-semibold px-6 py-3 rounded-lg text-sm transition"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </CandidateWorkspaceShell>
    );
  }

  const showDockedTutorial = tutorialOpen && !tutorialMinimized && !submittedData;

  return (
    <CandidateWorkspaceShell
      title="Application form"
      subtitle="Complete each section carefully to apply for training under the PM VIKAS Scheme."
      eyebrow={`NEW APPLICATION • STEP ${step} OF ${STEPS.length}`}
    >
      <div
        className={`grid grid-cols-1 ${
          showDockedTutorial ? "xl:grid-cols-[minmax(0,1fr)_390px] gap-6 items-start" : ""
        }`}
      >
        <div className="bg-white rounded-2xl border border-[#D9C5A3] p-6 sm:p-8 shadow-sm space-y-6 min-w-0">
          {/* Top Row & Helpdesk */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E9DEC8]">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8B5E3C] block">
                STEP {step} OF {STEPS.length}
              </span>
              <h2 className="font-serif text-2xl text-[#3B3028]">{STEPS[step - 1].title}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setTutorialOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF2E7] hover:bg-[#E1EAD4] text-[#3E492D] border border-[#5C6B45]/35 text-xs font-semibold transition cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#5C6B45]" />
                <span>{tutorialOpen ? "Hide Guide" : "Step-by-Step Guide"}</span>
              </button>
              <a
                href="tel:03852451495"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C6B45] hover:underline"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Helpdesk: 0385-245 1495
              </a>
            </div>
          </div>

          {/* Horizontal Circle-Number Stepper */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 items-center">
            {STEPS.map((s, idx) => {
              const done = step > s.id;
              const current = step === s.id;
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <div
                    data-tutorial-target={`apply-stepper-${s.id}`}
                    className="flex items-center gap-2 min-w-0 px-1 py-0.5 rounded-lg"
                  >
                    <span
                      className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 transition ${
                        done
                          ? "bg-[#5C6B45] text-[#F5EFE3]"
                          : current
                            ? "bg-[#8B5E3C] text-[#F5EFE3]"
                            : "bg-[#FAF6EE] text-[#6E5D50] border border-[#D9C5A3]"
                      }`}
                    >
                      {done ? "✓" : s.id}
                    </span>
                    <span
                      className={`text-xs truncate hidden sm:inline ${
                        current
                          ? "font-bold text-[#3B3028]"
                          : done
                            ? "font-semibold text-[#5C6B45]"
                            : "text-[#6E5D50]"
                      }`}
                    >
                      {s.short}
                    </span>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <div className={`hidden sm:block flex-1 h-[1px] ${done ? "bg-[#5C6B45]" : "bg-[#D9C5A3]"}`} />
                  )}
                </div>
              );
            })}
          </div>

          {/* Pop-out Alert Modal (used for server 409 / unexpected submission errors) */}
          {showErrorModal && error && (
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="apply-alert-title"
              className="fixed inset-0 z-50 bg-[#2A211B]/70 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div className="bg-[#FAF6EE] rounded-2xl shadow-2xl border border-[#8B5E3C] max-w-md w-full p-6 sm:p-7 space-y-5 text-center">
                <div className="w-14 h-14 rounded-full bg-[#FDF2EE] border border-[#8B5E3C]/40 text-[#8B5E3C] flex items-center justify-center mx-auto">
                  <AlertCircle className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <h3 id="apply-alert-title" className="font-serif text-2xl text-[#3B3028]">
                    {isDuplicateError ? "Candidate Already Applied for This Trade" : "Please Check Your Form"}
                  </h3>
                  <p className="text-sm text-[#6E5D50] leading-relaxed">{error}</p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
                  {isDuplicateError && (
                    <>
                      <Link
                        to="/dashboard"
                        className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#3B3028] hover:bg-[#2A211B] text-[#F5EFE3] text-sm font-semibold transition"
                      >
                        View My Applications
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setShowErrorModal(false);
                          goToStep(1);
                        }}
                        className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-[#D9C5A3] bg-white hover:bg-[#EDE3D2] text-[#3B3028] text-sm font-semibold transition cursor-pointer"
                      >
                        Choose Another Trade
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowErrorModal(false)}
                    className={`inline-flex items-center justify-center px-6 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                      isDuplicateError
                        ? "bg-[#EDE3D2] hover:bg-[#D9C5A3] text-[#3B3028]"
                        : "bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] w-full"
                    }`}
                  >
                    OK, Got It
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Inline Error Banner */}
          {error && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-[#FDF2EE] border border-[#8B5E3C]/50 text-[#632919] text-sm flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-[#8B5E3C] shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {/* STEP 1: Course & Personal Details */}
          {step === 1 && (
            <div className="space-y-5">
              <div data-tutorial-target="apply-trade-select" className="grid grid-cols-1 md:grid-cols-2 gap-4 p-2 -mx-2 rounded-xl">
                <div>
                  <label htmlFor="course-select" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                    Select Training Trade <span className="text-[#8B5E3C]">*</span>
                  </label>
                  <select
                    id="course-select"
                    value={selectedRoleId}
                    onChange={(e) => {
                      setSelectedRoleId(e.target.value);
                      clearFieldError("category_id");
                    }}
                    disabled={isCategoriesLoading}
                    aria-invalid={Boolean(fieldErrors.category_id)}
                    className={getFieldCls("category_id")}
                  >
                    <option value="">-- Choose a trade --</option>
                    {categories?.map((cat) => {
                      const isDisabled = !cat.is_approval_open;
                      const suffix = !cat.is_approval_open ? " — Admissions Closed" : "";
                      return (
                        <option key={cat.id} value={cat.id} disabled={isDisabled}>
                          {cat.title}
                          {suffix}
                        </option>
                      );
                    })}
                  </select>
                  {fieldErrors.category_id && (
                    <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.category_id}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="pref-training-district" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                    Preference of Training (District) <span className="text-[#8B5E3C]">*</span>
                  </label>
                  <select
                    id="pref-training-district"
                    value={preferredTrainingDistrict}
                    onChange={(e) => {
                      setPreferredTrainingDistrict(e.target.value);
                      clearFieldError("preferred_training_district");
                    }}
                    aria-invalid={Boolean(fieldErrors.preferred_training_district)}
                    className={getFieldCls("preferred_training_district")}
                  >
                    <option value="">-- Select preferred training district --</option>
                    {MANIPUR_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.preferred_training_district && (
                    <p className="text-xs font-medium text-[#A9442A] mt-1">
                      {fieldErrors.preferred_training_district}
                    </p>
                  )}
                </div>
              </div>

              {/* On-demand Autofill from My Profile / Clear Bar */}
              <div className="p-4 rounded-xl bg-[#FAF6EE] border border-[#D9C5A3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#5C6B45]">
                    Candidate Details
                  </div>
                  <p className="text-xs text-[#6E5D50]">
                    Fields start blank so you can apply for yourself or another candidate.
                  </p>
                  {autofillNotice && (
                    <p className="text-xs font-medium text-[#3E492D] pt-0.5">{autofillNotice}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    id="autofill-profile-btn"
                    type="button"
                    onClick={handleAutofillFromProfile}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5C6B45] hover:bg-[#4A5737] text-[#F5EFE3] text-xs font-semibold transition cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Autofill from My Profile</span>
                  </button>
                  <button
                    id="clear-candidate-fields-btn"
                    type="button"
                    onClick={handleClearCandidateFields}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#EDE3D2] text-[#3B3028] border border-[#D9C5A3] text-xs font-semibold transition cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5 text-[#8B5E3C]" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              <div data-tutorial-target="apply-personal-identity" className="space-y-5 p-2 -mx-2 rounded-xl">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="full-name" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Full Name <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <input
                      id="full-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        clearFieldError("full_name");
                      }}
                      aria-invalid={Boolean(fieldErrors.full_name)}
                      placeholder="As written on Aadhaar Card"
                      className={getFieldCls("full_name")}
                    />
                    {fieldErrors.full_name && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.full_name}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="guardian-name" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Father&apos;s Name <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <input
                      id="guardian-name"
                      type="text"
                      value={guardianName}
                      onChange={(e) => {
                        setGuardianName(e.target.value);
                        clearFieldError("guardian_name");
                      }}
                      aria-invalid={Boolean(fieldErrors.guardian_name)}
                      placeholder="Enter father's full name"
                      className={getFieldCls("guardian_name")}
                    />
                    {fieldErrors.guardian_name && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.guardian_name}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                  <div>
                    <label htmlFor="dob" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Date of Birth <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <DateOfBirthPicker
                      id="dob"
                      value={dob}
                      onChange={(val) => {
                        setDob(val);
                        clearFieldError("dob");
                      }}
                      inputClassName={getFieldCls("dob")}
                    />
                    {fieldErrors.dob && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.dob}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="gender" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Gender
                    </label>
                    <select
                      id="gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className={getFieldCls("gender")}
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>

                  <FileUploadField
                    label="Passport-Size Photograph"
                    value={photographUrl}
                    onChange={setPhotographUrl}
                    onStatusChange={(s) => setUploadState("photograph", s)}
                    buttonText="Upload Photo"
                    compact
                  />
                </div>

                {/* Social Category Dropdown + Optional Certificate Upload Side-by-Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start p-4 rounded-xl bg-[#FAF6EE]/60 border border-[#E9DEC8]">
                  <div>
                    <label htmlFor="social-cat" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Social Category <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <select
                      id="social-cat"
                      value={socialCategory}
                      onChange={(e) => setSocialCategory(e.target.value)}
                      className={getFieldCls("social_category")}
                    >
                      <option value="ST">ST</option>
                      <option value="OBC">OBC</option>
                      <option value="SC">SC</option>
                      <option value="OTHER">Minority / Other</option>
                    </select>
                  </div>

                  <FileUploadField
                    label={SOCIAL_CERT_LABELS[socialCategory] || "ST / Minority Certificate"}
                    value={documents.category_disability_cert}
                    onChange={(url) =>
                      setDocuments((prev) => ({ ...prev, category_disability_cert: url }))
                    }
                    onStatusChange={(s) => setUploadState("category_disability_cert", s)}
                    buttonText="Upload Certificate"
                    compact
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="apply-district" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      District (Manipur) <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <select
                      id="apply-district"
                      value={district}
                      onChange={(e) => {
                        setDistrict(e.target.value);
                        setSubDivision("");
                        setUseCustomSubDivision(false);
                        setVillage("");
                        setUseCustomVillage(false);
                        clearFieldError("district");
                      }}
                      aria-invalid={Boolean(fieldErrors.district)}
                      className={getFieldCls("district")}
                    >
                      <option value="">-- Select district --</option>
                      {MANIPUR_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.district && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.district}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="sub-division" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Sub-Division <span className="text-[#8B5E3C]">*</span>
                    </label>
                    {(() => {
                      const subDivOptions = getSubDivisionsForDistrict(district);
                      const isCustomSubDiv =
                        useCustomSubDivision || (Boolean(subDivision) && !subDivOptions.includes(subDivision));
                      return (
                        <div className="space-y-2">
                          <select
                            id="sub-division"
                            value={isCustomSubDiv ? "__OTHER__" : subDivision}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "__OTHER__") {
                                setUseCustomSubDivision(true);
                                setSubDivision("");
                                setVillage("");
                                setUseCustomVillage(false);
                              } else {
                                setUseCustomSubDivision(false);
                                setSubDivision(val);
                                setVillage("");
                                setUseCustomVillage(false);
                              }
                              clearFieldError("sub_division");
                            }}
                            disabled={!district}
                            aria-invalid={Boolean(fieldErrors.sub_division)}
                            className={getFieldCls("sub_division")}
                          >
                            <option value="">
                              {district ? "Select Sub-Division" : "Select District first"}
                            </option>
                            {subDivOptions.map((sd) => (
                              <option key={sd} value={sd}>
                                {sd}
                              </option>
                            ))}
                            {district && <option value="__OTHER__">Other (enter manually)</option>}
                          </select>
                          {isCustomSubDiv && (
                            <input
                              type="text"
                              value={subDivision}
                              onChange={(e) => {
                                setSubDivision(e.target.value);
                                clearFieldError("sub_division");
                              }}
                              placeholder="Enter Sub-Division name"
                              aria-invalid={Boolean(fieldErrors.sub_division)}
                              className={getFieldCls("sub_division")}
                            />
                          )}
                          {fieldErrors.sub_division && (
                            <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.sub_division}</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <label htmlFor="village" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Village <span className="text-[#8B5E3C]">*</span>
                    </label>
                    {(() => {
                      const villageOptions = getVillagesForSubDivision(district, subDivision);
                      const isCustomVillage =
                        useCustomVillage ||
                        useCustomSubDivision ||
                        (Boolean(village) && !villageOptions.includes(village));
                      return (
                        <div className="space-y-2">
                          {!useCustomSubDivision && (
                            <select
                              id="village"
                              value={isCustomVillage ? "__OTHER__" : village}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "__OTHER__") {
                                  setUseCustomVillage(true);
                                  setVillage("");
                                } else {
                                  setUseCustomVillage(false);
                                  setVillage(val);
                                }
                                clearFieldError("village");
                              }}
                              disabled={!district || !subDivision}
                              aria-invalid={Boolean(fieldErrors.village)}
                              className={getFieldCls("village")}
                            >
                              <option value="">
                                {!district
                                  ? "Select District first"
                                  : !subDivision
                                  ? "Select Sub-Division first"
                                  : "Select Village / Town"}
                              </option>
                              {villageOptions.map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                              {district && subDivision && (
                                <option value="__OTHER__">Other (enter manually)</option>
                              )}
                            </select>
                          )}
                          {isCustomVillage && (
                            <input
                              id={useCustomSubDivision ? "village" : undefined}
                              type="text"
                              value={village}
                              onChange={(e) => {
                                setVillage(e.target.value);
                                clearFieldError("village");
                              }}
                              placeholder="Enter Village / Locality name"
                              aria-invalid={Boolean(fieldErrors.village)}
                              className={getFieldCls("village")}
                            />
                          )}
                          {fieldErrors.village && (
                            <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.village}</p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="alt-mobile" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Contact / Alt Mobile <span className="text-xs font-normal text-[#6E5D50]">(Optional)</span>
                    </label>
                    <input
                      id="alt-mobile"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={mobileNumber}
                      onChange={(e) => {
                        setMobileNumber(e.target.value.replace(/\D/g, "").slice(0, 10));
                        clearFieldError("alt_mobile");
                      }}
                      aria-invalid={Boolean(fieldErrors.alt_mobile)}
                      placeholder="10-digit mobile number"
                      className={getFieldCls("alt_mobile")}
                    />
                    {fieldErrors.alt_mobile && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.alt_mobile}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="email" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Email Address <span className="text-xs font-normal text-[#6E5D50]">(Optional)</span>
                    </label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError("email");
                      }}
                      aria-invalid={Boolean(fieldErrors.email)}
                      placeholder="name@example.com (optional)"
                      className={getFieldCls("email")}
                    />
                    {fieldErrors.email && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.email}</p>
                    )}
                  </div>
                </div>

                {/* Address + Optional Address Proof Upload Side-by-Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <div>
                    <label htmlFor="address" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Full Home Address <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <textarea
                      id="address"
                      rows={3}
                      value={permanentAddress}
                      onChange={(e) => {
                        setPermanentAddress(e.target.value);
                        clearFieldError("address_full");
                      }}
                      aria-invalid={Boolean(fieldErrors.address_full)}
                      placeholder="House No, Street/Village, Post Office, District, PIN Code"
                      className={getFieldCls("address_full")}
                    />
                    {fieldErrors.address_full && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.address_full}</p>
                    )}
                  </div>

                  <FileUploadField
                    label="Address Proof"
                    value={documents.address_proof}
                    onChange={(url) => setDocuments((prev) => ({ ...prev, address_proof: url }))}
                    onStatusChange={(s) => setUploadState("address_proof", s)}
                    buttonText="Upload Proof"
                    compact
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[#E9DEC8]">
                <span className="text-xs text-[#6E5D50]">* Required fields</span>
                <button
                  type="button"
                  onClick={handleNextFromStep1}
                  disabled={hasUploadingFiles}
                  className="inline-flex items-center gap-2 bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold px-7 py-3 rounded-lg text-sm transition disabled:opacity-50 cursor-pointer"
                >
                  <span>{hasUploadingFiles ? "Uploading files..." : "Continue to Education & Bank Details"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Education, Mandatory Aadhaar & Stipend Bank Details */}
          {step === 2 && (
            <div className="space-y-6">
              <div data-tutorial-target="apply-edu-id-section" className="space-y-6 p-2 -mx-2 rounded-xl">
                {/* Education Dropdown + Optional Certificate Upload Side-by-Side */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start p-4 rounded-xl bg-[#FAF6EE]/60 border border-[#E9DEC8]">
                  <div>
                    <label htmlFor="qual" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Highest Education Level <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <select
                      id="qual"
                      value={highestQual}
                      onChange={(e) => setHighestQual(e.target.value)}
                      className={getFieldCls("highest_qual")}
                    >
                      <option value="NO_FORMAL">No Formal Schooling</option>
                      <option value="CLASS_V">Class 5 Pass</option>
                      <option value="BELOW_VIII">Below Class 8</option>
                      <option value="CLASS_VIII">Class 8 Pass</option>
                      <option value="CLASS_X">Class 10 Pass</option>
                      <option value="CLASS_XII">Class 12 Pass</option>
                      <option value="GRADUATE">Graduate or Higher</option>
                    </select>
                  </div>

                  <FileUploadField
                    label={`Education Certificate (${QUAL_LABELS[highestQual] || "Qualification"})`}
                    value={documents.edu_cert}
                    onChange={(url) => setDocuments((prev) => ({ ...prev, edu_cert: url }))}
                    onStatusChange={(s) => setUploadState("edu_cert", s)}
                    buttonText="Upload Certificate"
                    compact
                  />

                  <div>
                    <label htmlFor="exp" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Craft / Weaving Experience
                    </label>
                    <select
                      id="exp"
                      value={experience}
                      onChange={(e) => setExperience(e.target.value)}
                      className={getFieldCls()}
                    >
                      <option value="None">None / Beginner</option>
                      <option value="1-3 years">1 to 3 years</option>
                      <option value="3+ years">More than 3 years</option>
                    </select>
                  </div>
                </div>

                {/* Mandatory Aadhaar Card + Upload Immediately Beside */}
                <div className="pt-4 border-t border-[#E9DEC8] space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#3B3028]">
                      Aadhaar Card Details (Mandatory ID) <span className="text-[#8B5E3C]">*</span>
                    </h3>
                    <p className="text-xs text-[#6E5D50]">
                      Aadhaar is the only mandatory identity document. Enter the last 4 digits and upload a clear copy of your Aadhaar Card.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    <div>
                      <label htmlFor="gov-id-last4" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                        Last 4 Digits of Aadhaar <span className="text-[#8B5E3C]">*</span>
                      </label>
                      <input
                        id="gov-id-last4"
                        type="text"
                        maxLength={4}
                        value={govIdLast4}
                        onChange={(e) => {
                          setGovIdLast4(
                            e.target.value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase()
                          );
                          clearFieldError("gov_id_last4");
                        }}
                        required
                        aria-invalid={Boolean(fieldErrors.gov_id_last4)}
                        placeholder="e.g. 4321"
                        className={getFieldCls("gov_id_last4")}
                      />
                      {fieldErrors.gov_id_last4 && (
                        <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.gov_id_last4}</p>
                      )}
                    </div>

                    <div>
                      <FileUploadField
                        label="Aadhaar Card Upload"
                        triggerId="upload-trigger-id_proof"
                        value={documents.id_proof}
                        onChange={(url) => {
                          setDocuments((prev) => ({ ...prev, id_proof: url }));
                          clearFieldError("id_proof");
                        }}
                        onStatusChange={(s) => setUploadState("id_proof", s)}
                        buttonText="Upload Aadhaar"
                        compact
                        required
                      />
                      {fieldErrors.id_proof && (
                        <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.id_proof}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Mandatory Bank Account Details for Monthly Stipend */}
              <div data-tutorial-target="apply-bank-section" className="pt-4 border-t border-[#E9DEC8] space-y-4 p-2 -mx-2 rounded-xl">
                <div>
                  <h3 className="text-sm font-bold text-[#3B3028]">
                    Bank Account Details for Monthly Stipend <span className="text-[#8B5E3C]">*</span>
                  </h3>
                  <p className="text-xs text-[#6E5D50]">
                    Required for transferring your monthly training stipend directly to your bank account. Enter details from your bank passbook.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bank-holder" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Account Holder Name <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <input
                      id="bank-holder"
                      type="text"
                      required
                      value={bankHolderName}
                      onChange={(e) => {
                        setBankHolderName(e.target.value);
                        clearFieldError("bank_holder_name");
                      }}
                      aria-invalid={Boolean(fieldErrors.bank_holder_name)}
                      placeholder="Name as on bank passbook"
                      className={getFieldCls("bank_holder_name")}
                    />
                    {fieldErrors.bank_holder_name && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.bank_holder_name}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="bank-select" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Bank Name <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <select
                      id="bank-select"
                      required
                      value={selectedBank}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedBank(val);
                        setSelectedBranchIfsc("");
                        setBankNameBranch("");
                        setIfscCode("");
                        clearFieldError("bank_select", "bank_branch_select", "bank_name_branch", "ifsc_code");
                      }}
                      aria-invalid={Boolean(fieldErrors.bank_select)}
                      className={getFieldCls("bank_select")}
                    >
                      <option value="">Select bank</option>
                      {uniqueBanks.map((bank) => (
                        <option key={bank} value={bank}>
                          {bank}
                        </option>
                      ))}
                      <option value={OTHER_BANK_OPTION}>Other (Enter manually)</option>
                    </select>
                    {fieldErrors.bank_select && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.bank_select}</p>
                    )}
                  </div>
                  {selectedBank !== OTHER_BANK_OPTION && (
                    <div>
                      <label htmlFor="bank-branch-select" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                        Branch <span className="text-[#8B5E3C]">*</span>
                      </label>
                      <select
                        id="bank-branch-select"
                        required
                        disabled={!selectedBank}
                        value={selectedBranchIfsc}
                        onChange={(e) => {
                          const ifsc = e.target.value;
                          setSelectedBranchIfsc(ifsc);
                          const match = branchesForSelectedBank.find((b) => b.ifsc === ifsc);
                          if (match) {
                            setBankNameBranch(`${match.bank} - ${match.branch} (${match.district})`);
                            setIfscCode(match.ifsc);
                          } else {
                            setBankNameBranch("");
                            setIfscCode("");
                          }
                          clearFieldError("bank_branch_select", "bank_name_branch", "ifsc_code");
                        }}
                        aria-invalid={Boolean(fieldErrors.bank_branch_select)}
                        className={getFieldCls("bank_branch_select")}
                      >
                        <option value="">{selectedBank ? "Select branch" : "Select a bank first"}</option>
                        {branchesForSelectedBank.map((b) => (
                          <option key={b.ifsc} value={b.ifsc}>
                            {b.branch} ({b.district})
                          </option>
                        ))}
                      </select>
                      {fieldErrors.bank_branch_select && (
                        <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.bank_branch_select}</p>
                      )}
                    </div>
                  )}
                  <div>
                    <label htmlFor="bank-name" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Bank &amp; Branch Name <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <input
                      id="bank-name"
                      type="text"
                      required
                      readOnly={selectedBank !== OTHER_BANK_OPTION}
                      value={bankNameBranch}
                      onChange={(e) => {
                        setBankNameBranch(e.target.value);
                        clearFieldError("bank_name_branch");
                      }}
                      aria-invalid={Boolean(fieldErrors.bank_name_branch)}
                      placeholder={
                        selectedBank === OTHER_BANK_OPTION
                          ? "e.g. SBI Imphal Main Branch"
                          : "Auto-filled from selected branch"
                      }
                      className={getFieldCls("bank_name_branch")}
                    />
                    {fieldErrors.bank_name_branch && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.bank_name_branch}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="acc-num" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      Account Number <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <input
                      id="acc-num"
                      type="text"
                      inputMode="numeric"
                      maxLength={20}
                      required
                      value={accountNumber}
                      onChange={(e) => {
                        setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 20));
                        clearFieldError("account_number");
                      }}
                      aria-invalid={Boolean(fieldErrors.account_number)}
                      placeholder="6 to 20 digit bank account number"
                      className={getFieldCls("account_number")}
                    />
                    {fieldErrors.account_number && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.account_number}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="ifsc" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                      IFSC Code <span className="text-[#8B5E3C]">*</span>
                    </label>
                    <input
                      id="ifsc"
                      type="text"
                      maxLength={11}
                      required
                      readOnly={selectedBank !== OTHER_BANK_OPTION}
                      value={ifscCode}
                      onChange={(e) => {
                        setIfscCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 11).toUpperCase());
                        clearFieldError("ifsc_code");
                      }}
                      aria-invalid={Boolean(fieldErrors.ifsc_code)}
                      placeholder={
                        selectedBank === OTHER_BANK_OPTION
                          ? "e.g. SBIN0000123"
                          : "Auto-filled from selected branch"
                      }
                      className={`${getFieldCls("ifsc_code")} uppercase`}
                    />
                    {fieldErrors.ifsc_code && (
                      <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.ifsc_code}</p>
                    )}
                  </div>
                </div>

                {/* Other Supporting Document (Optional) */}
                <div className="p-4 rounded-xl border border-[#D9C5A3] bg-[#FAF6EE] space-y-3 mt-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <div>
                      <label htmlFor="other-doc-label" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                        Any Other Document <span className="text-xs font-normal text-[#6E5D50]">(Optional)</span>
                      </label>
                      <input
                        id="other-doc-label"
                        type="text"
                        value={otherDocLabel}
                        onChange={(e) => setOtherDocLabel(e.target.value)}
                        placeholder="Document name (e.g. Weaver ID Card)"
                        className="w-full border border-[#D9C5A3] rounded-lg px-4 py-2.5 text-sm bg-white focus:ring-2 focus:ring-[#8B5E3C]/25 focus:outline-none text-[#3B3028]"
                      />
                    </div>
                    <FileUploadField
                      label="Upload Other Document"
                      value={documents.other_doc}
                      onChange={(url) => setDocuments((prev) => ({ ...prev, other_doc: url }))}
                      onStatusChange={(s) => setUploadState("other_doc", s)}
                      compact
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[#E9DEC8]">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-[#3B3028] bg-[#FAF6EE] hover:bg-[#EDE3D2] border border-[#D9C5A3] transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep2}
                  disabled={hasUploadingFiles}
                  className="inline-flex items-center gap-2 bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold px-7 py-2.5 rounded-lg text-sm transition disabled:opacity-50 cursor-pointer"
                >
                  <span>{hasUploadingFiles ? "Uploading files..." : "Review Application"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Review & Submit */}
          {step === 3 && (
            <div data-tutorial-target="apply-review-section" className="space-y-6 p-2 -mx-2 rounded-xl">
              <p className="text-sm text-[#6E5D50]">
                Please verify your information carefully before final submission.
              </p>

              {/* Summary Section 1 */}
              <div className="rounded-xl border border-[#D9C5A3] bg-[#FAF6EE]/60 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9C5A3] pb-2">
                  <h3 className="font-bold text-sm text-[#3B3028]">Course, Personal &amp; Address Details</h3>
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B5E3C] hover:underline cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#3B3028]">
                  <div><span className="text-[#6E5D50]">Trade:</span> <strong>{selectedCategory?.title}</strong></div>
                  <div><span className="text-[#6E5D50]">Preference of Training:</span> <strong>{preferredTrainingDistrict || "—"}</strong></div>
                  <div><span className="text-[#6E5D50]">Full Name:</span> <strong>{fullName}</strong></div>
                  <div><span className="text-[#6E5D50]">Father&apos;s Name:</span> <strong>{guardianName}</strong></div>
                  <div><span className="text-[#6E5D50]">Date of Birth:</span> <strong>{dob}</strong></div>
                  <div><span className="text-[#6E5D50]">Gender / Category:</span> <strong>{gender} / {socialCategory}</strong></div>
                  <div><span className="text-[#6E5D50]">District:</span> <strong>{district}</strong></div>
                  {subDivision && <div><span className="text-[#6E5D50]">Sub-Division:</span> <strong>{subDivision}</strong></div>}
                  {village && <div><span className="text-[#6E5D50]">Village:</span> <strong>{village}</strong></div>}
                  {mobileNumber && <div><span className="text-[#6E5D50]">Contact Mobile:</span> <strong className="font-mono">{mobileNumber}</strong></div>}
                  {email && <div><span className="text-[#6E5D50]">Email:</span> <strong>{email}</strong></div>}
                  <div className="sm:col-span-2"><span className="text-[#6E5D50]">Address:</span> <strong>{permanentAddress}</strong></div>
                </div>
              </div>

              {/* Summary Section 2 */}
              <div className="rounded-xl border border-[#D9C5A3] bg-[#FAF6EE]/60 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9C5A3] pb-2">
                  <h3 className="font-bold text-sm text-[#3B3028]">Education, Aadhaar ID &amp; Bank Details</h3>
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B5E3C] hover:underline cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#3B3028]">
                  <div><span className="text-[#6E5D50]">Education:</span> <strong>{QUAL_LABELS[highestQual] || highestQual}</strong></div>
                  <div><span className="text-[#6E5D50]">Experience:</span> <strong>{experience}</strong></div>
                  <div><span className="text-[#6E5D50]">Government ID:</span> <strong>Aadhaar Card (****{govIdLast4})</strong></div>
                  <div><span className="text-[#6E5D50]">Account Holder:</span> <strong>{bankHolderName}</strong></div>
                  <div><span className="text-[#6E5D50]">Bank &amp; Branch:</span> <strong>{bankNameBranch}</strong></div>
                  <div><span className="text-[#6E5D50]">Account Number / IFSC:</span> <strong className="font-mono">{accountNumber} / {ifscCode}</strong></div>
                </div>
              </div>

              {/* Summary Section 3 */}
              <div className="rounded-xl border border-[#D9C5A3] bg-[#FAF6EE]/60 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#D9C5A3] pb-2">
                  <h3 className="font-bold text-sm text-[#3B3028]">Uploaded Documents</h3>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B5E3C] hover:underline cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Step 1 Docs
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B5E3C] hover:underline cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Step 2 Docs
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#3B3028]">
                  {[
                    { label: "Aadhaar Card Copy (Required)", ok: Boolean(documents.id_proof), required: true },
                    { label: "Passport-Size Photograph (Optional)", ok: Boolean(photographUrl), required: false },
                    { label: `${SOCIAL_CERT_LABELS[socialCategory] || "ST / Minority Certificate"} (Optional)`, ok: Boolean(documents.category_disability_cert), required: false },
                    { label: "Address Proof (Optional)", ok: Boolean(documents.address_proof), required: false },
                    { label: `Education Certificate (${QUAL_LABELS[highestQual] || highestQual}) (Optional)`, ok: Boolean(documents.edu_cert), required: false },
                    ...(documents.other_doc ? [{ label: otherDocLabel.trim() || "Other Supporting Document", ok: true, required: false }] : []),
                  ].map((d) => (
                    <div key={d.label} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-[#D9C5A3]">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            d.ok ? "text-[#5C6B45]" : d.required ? "text-[#A9442A]" : "text-[#D9C5A3]"
                          }`}
                        />
                        <span className="font-medium truncate">{d.label}</span>
                      </div>
                      <span className="text-[11px] text-[#6E5D50] shrink-0">
                        {d.ok ? "Uploaded" : d.required ? "Missing" : "Not attached"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Declaration */}
              <div>
                <label
                  htmlFor="apply-confirm-review"
                  className={`flex items-start gap-3 p-4 rounded-xl bg-[#EEF2E7] border cursor-pointer ${
                    fieldErrors.confirmed_review ? "border-[#A9442A] ring-2 ring-[#A9442A]/20" : "border-[#5C6B45]/35"
                  }`}
                >
                  <input
                    id="apply-confirm-review"
                    type="checkbox"
                    checked={confirmedReview}
                    onChange={(e) => {
                      setConfirmedReview(e.target.checked);
                      if (e.target.checked) clearFieldError("confirmed_review");
                    }}
                    aria-invalid={Boolean(fieldErrors.confirmed_review)}
                    className="mt-1 w-4 h-4 accent-[#5C6B45] rounded border-[#D9C5A3]"
                  />
                  <span className="text-sm text-[#3B3028] leading-relaxed">
                    I confirm that all the information and documents provided above are true and correct to the best of my knowledge.
                  </span>
                </label>
                {fieldErrors.confirmed_review && (
                  <p className="text-xs font-medium text-[#A9442A] mt-1">{fieldErrors.confirmed_review}</p>
                )}
              </div>

              {(hasUploadingFiles || hasFailedUploads || !allMandatoryDocsUploaded) && (
                <div className="p-3.5 rounded-xl bg-[#FDF2EE] border border-[#8B5E3C]/40 text-xs text-[#632919] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#8B5E3C] shrink-0" />
                  <span>
                    {hasUploadingFiles
                      ? "Please wait for all file uploads to finish before submitting."
                      : hasFailedUploads
                        ? "One or more file uploads failed. Please retry or re-upload them before submitting."
                        : "Mandatory Aadhaar Card copy must be uploaded before submitting."}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-[#E9DEC8]">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-[#3B3028] bg-[#FAF6EE] hover:bg-[#EDE3D2] border border-[#D9C5A3] transition disabled:opacity-50 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleStep3SubmitClick}
                  disabled={loading || hasUploadingFiles || hasFailedUploads}
                  className="inline-flex items-center gap-2 bg-[#5C6B45] hover:bg-[#4A5737] text-[#F5EFE3] font-semibold px-8 py-3 rounded-lg text-sm shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {loading
                      ? "Submitting..."
                      : hasUploadingFiles
                        ? "Uploading files..."
                        : "Submit Application"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        <Modal
          isOpen={confirmSubmitOpen}
          onClose={() => !loading && setConfirmSubmitOpen(false)}
          size="md"
          eyebrow="FINAL CONFIRMATION"
          title="Submit Your Application?"
          subtitle="Please confirm before sending your application for official review."
          headerIcon={<CheckCircle2 className="w-5 h-5 text-[#D9C5A3]" aria-hidden="true" />}
          bodyClassName="p-5 sm:p-6 space-y-4"
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmSubmitOpen(false)}
                disabled={loading}
              >
                Review Again
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={loading}
                disabled={loading || hasUploadingFiles || hasFailedUploads || !allMandatoryDocsUploaded}
                onClick={() => handleFinalSubmit(false)}
              >
                {loading ? "Submitting Application..." : "Confirm & Submit"}
              </Button>
            </div>
          }
        >
          <div className="space-y-3 text-sm text-[#3B3028]">
            <p className="text-[#6E5D50]">
              Once submitted, your application for{" "}
              <strong className="text-[#3B3028]">{selectedCategory?.title || "the selected trade"}</strong>{" "}
              will be locked for verification by MHHDC administrators.
            </p>
            <div className="p-3.5 rounded-xl bg-[#FAF6EE] border border-[#D9C5A3] text-xs space-y-1.5">
              <div><span className="text-[#6E5D50]">Applicant:</span> <strong>{fullName}</strong></div>
              <div><span className="text-[#6E5D50]">Preference of Training:</span> <strong>{preferredTrainingDistrict}</strong></div>
              <div><span className="text-[#6E5D50]">Bank IFSC:</span> <strong className="font-mono">{ifscCode}</strong></div>
              <div className="text-[#3E492D] font-semibold">Mandatory Aadhaar Card verified and uploaded</div>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={Boolean(dupWarning)}
          onClose={() => {
            if (!loading) {
              setDupWarning(null);
              setDupAckChecked(false);
            }
          }}
          size="md"
          eyebrow="Duplicate Check"
          title="Similar Application Found"
          subtitle="Please review carefully before continuing."
          footer={
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDupWarning(null);
                  setDupAckChecked(false);
                }}
                disabled={loading}
              >
                Go Back &amp; Check
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={loading}
                disabled={loading || !dupAckChecked}
                onClick={() => handleFinalSubmit(true)}
              >
                {loading ? "Submitting..." : "Confirm & Submit Anyway"}
              </Button>
            </div>
          }
        >
          <div className="space-y-4 text-sm text-[#3B3028]">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
              {dupWarning?.message}
            </div>
            {dupWarning?.matches && dupWarning.matches.length > 0 && (
              <div className="space-y-2">
                {dupWarning.matches.map((m, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-[#FAF6EE] border border-[#D9C5A3] text-xs space-y-0.5"
                  >
                    <div className="font-semibold text-[#3B3028]">
                      {m.same_account
                        ? `${m.full_name || "Your candidate"} (${m.registration_no || "Active"})`
                        : "Another account has a similar active record"}
                    </div>
                    <div className="text-[#6E5D50]">
                      Match type: <span className="font-mono">{m.reason}</span>
                      {m.same_account && m.status ? ` • Status: ${m.status}` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#3B3028]">
              <input
                type="checkbox"
                checked={dupAckChecked}
                onChange={(e) => setDupAckChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#C9AF89] text-[#8B5E3C] focus:ring-[#8B5E3C]"
              />
              <span>
                I confirm this application is for a <strong>different individual</strong> and understand reviewers will verify the flagged record.
              </span>
            </label>
          </div>
        </Modal>

        <GuidedTutorial
          title="Application Guide"
          storageKey={APPLY_TUTORIAL_STORAGE_KEY}
          steps={APPLY_TUTORIAL_STEPS}
          activeFormStep={step}
          isOpen={tutorialOpen && !submittedData}
          onOpenChange={(open) => {
            setTutorialOpen(open);
            if (open) setTutorialMinimized(false);
          }}
          minimized={tutorialMinimized}
          onMinimizedChange={setTutorialMinimized}
        />
      </div>
    </CandidateWorkspaceShell>
  );
}
