import { useState } from "react";
import { Link } from "react-router-dom";
import { resetPasswordOnsite } from "../api";
import DateOfBirthPicker from "../components/DateOfBirthPicker";
import {
  Smartphone,
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";

export default function ForgotPasswordPage() {
  const [mobile, setMobile] = useState("");
  const [dob, setDob] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const focusFieldById = (id: string) => {
    const el = document.getElementById(id) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => el.focus({ preventScroll: true }), 100);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!/^\d{10}$/.test(mobile.trim())) {
      setError("Please enter your valid 10-digit registered phone number.");
      focusFieldById("fp-mobile");
      return;
    }
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setError("Please select your registered Date of Birth.");
      focusFieldById("fp-dob");
      return;
    }
    if (fatherName.trim().length < 2) {
      setError("Please enter your Father's Name as registered.");
      focusFieldById("fp-father");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      focusFieldById("fp-new-pass");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirm password do not match.");
      focusFieldById("fp-confirm-pass");
      return;
    }

    setLoading(true);
    try {
      const res = await resetPasswordOnsite({
        mobile_number: mobile.trim(),
        dob,
        father_name: fatherName.trim(),
        new_password: newPassword,
      });
      setSuccessMsg(
        res.message || "Your password has been reset successfully. Please sign in with your new password."
      );
    } catch (err: any) {
      setError(
        err.response?.data?.error ||
          "Unable to verify your details. Please check your phone number, date of birth, and father's name."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-8 sm:my-12">
      <div className="bg-white border border-[#D9C5A3] rounded-2xl p-6 sm:p-10 shadow-sm space-y-6">
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#5C6B45] block">
            ACCOUNT RECOVERY
          </span>
          <h1 className="font-serif text-3xl text-[#3B3028]">Reset your password</h1>
          <p className="text-sm text-[#6E5D50]">
            Verify your registered phone number, date of birth, and father&apos;s name to set a new password.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-[#FDF2EE] border border-[#8B5E3C]/50 text-[#632919] text-sm flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-[#8B5E3C] shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        {successMsg ? (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#EEF2E7] border border-[#5C6B45]/40 text-[#3E492D] text-sm flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#5C6B45] shrink-0 mt-0.5" />
              <div>{successMsg}</div>
            </div>
            <Link
              to="/login"
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-lg bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold text-sm shadow-sm transition"
            >
              <span>Sign in with new password</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="fp-mobile" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                Registered Phone Number <span className="text-[#8B5E3C]">*</span>
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8D7B6D]" />
                <input
                  id="fp-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="Enter 10-digit phone number"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] text-[#3B3028]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fp-dob" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                Date of Birth <span className="text-[#8B5E3C]">*</span>
              </label>
              <DateOfBirthPicker
                id="fp-dob"
                value={dob}
                onChange={setDob}
                inputClassName="w-full px-4 py-3 text-sm bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] text-[#3B3028]"
              />
            </div>

            <div>
              <label htmlFor="fp-father" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                Father&apos;s Name <span className="text-[#8B5E3C]">*</span>
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8D7B6D]" />
                <input
                  id="fp-father"
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="As entered during registration"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] text-[#3B3028]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fp-new-pass" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                New Password <span className="text-[#8B5E3C]">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8D7B6D]" />
                <input
                  id="fp-new-pass"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-10 pr-11 py-3 text-sm bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] text-[#3B3028]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E5D50] hover:text-[#3B3028] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="fp-confirm-pass" className="block text-sm font-semibold text-[#3B3028] mb-1.5">
                Confirm New Password <span className="text-[#8B5E3C]">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8D7B6D]" />
                <input
                  id="fp-confirm-pass"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-[#FAF6EE] border border-[#D9C5A3] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/25 focus:border-[#8B5E3C] text-[#3B3028]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-lg bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold text-sm shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? "Verifying & Resetting..." : "Reset Password"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-[#E9DEC8] flex items-center justify-between text-xs text-[#6E5D50]">
          <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-[#5C6B45] hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </Link>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5C6B45]" />
            <span>Protected by rate limiting</span>
          </span>
        </div>
      </div>
    </div>
  );
}
