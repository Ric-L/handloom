import { useState, useId } from "react";
import { useNavigate, useLocation, useSearchParams, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { adminLogin } from "../../api";
import { queryClient } from "../../lib/queryClient";
import { Alert, Button } from "../../components/ui";
import { Lock, Smartphone, KeyRound, Eye, EyeOff } from "lucide-react";

const adminLoginSchema = z.object({
  mobile_number: z.string().regex(/^\d{10}$/, "Administrator mobile number must be exactly 10 digits"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type AdminLoginFormValues = z.infer<typeof adminLoginSchema>;

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isSessionExpired = searchParams.get("reason") === "session_expired";

  const mobileId = useId();
  const passwordId = useId();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = (location.state as { from?: Location })?.from?.pathname || "/admin";

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<AdminLoginFormValues>({
    resolver: zodResolver(adminLoginSchema),
  });

  const onSubmit = async (data: AdminLoginFormValues) => {
    setIsSubmitting(true);
    setServerError(null);
    try {
      const response = await adminLogin(data);
      queryClient.clear();
      localStorage.setItem("token", response.token);
      localStorage.setItem("user", JSON.stringify(response.user));
      navigate(from, { replace: true });
    } catch (err: any) {
      if (!err.response) {
        setServerError(
          "Unable to reach the admission server. Please verify the backend service is running and API/CORS settings allow this origin."
        );
      } else {
        setServerError(
          err.response?.data?.error ||
            "Authentication failed. Verify your administrator credentials and privileges."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = (mobile: string, password: string) => {
    setValue("mobile_number", mobile);
    setValue("password", password);
    setServerError(null);
  };

  return (
    <div className="min-h-screen bg-[#2A211B] text-[#F5EFE3] flex flex-col justify-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center min-w-0">
        <div className="flex justify-center">
          <div className="bg-[#FAF6EE] px-4 py-2.5 rounded-2xl flex items-center justify-center shadow-xl border border-[#D9C5A3]">
            <img
              src="/mhhdcl-logo.png"
              alt="Manipur Handloom & Handicrafts Development Corporation Ltd."
              className="h-16 w-auto object-contain"
            />
          </div>
        </div>
        <span className="mt-4 inline-block text-[11px] font-bold uppercase tracking-[0.18em] text-[#D9C5A3]">
          STAFF ACCESS
        </span>
        <h1 className="mt-1 font-serif text-3xl tracking-tight text-[#F5EFE3]">
          MHHDC Admin Portal
        </h1>
        <p className="mt-1 text-xs text-[#D9C5A3]/90 font-medium">
          Manipur Handloom &amp; Handicrafts Development Corporation Ltd.
        </p>
        <p className="mt-1.5 text-xs text-[#D9C5A3]/75">
          Restricted access for Reviewer Administrators and Super Administrators only.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md min-w-0">
        <div className="bg-[#FAF6EE] text-[#3B3028] py-6 px-5 sm:py-8 sm:px-10 shadow-2xl rounded-2xl border border-[#D9C5A3] space-y-5">
          {isSessionExpired && (
            <Alert variant="warning" title="Security Logout">
              Administrator session automatically expired after 30 minutes of inactivity in compliance with portal security guidelines. Please sign in again.
            </Alert>
          )}

          {serverError && <Alert variant="error">{serverError}</Alert>}

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div>
              <label
                htmlFor={mobileId}
                className="block text-xs font-semibold text-[#3B3028] uppercase tracking-wider mb-1.5"
              >
                Admin Mobile Number <span className="text-[#8B5E3C]">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8D7B6D]">
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  id={mobileId}
                  type="tel"
                  inputMode="numeric"
                  {...register("mobile_number")}
                  placeholder="10-digit registered number"
                  maxLength={10}
                  aria-invalid={Boolean(errors.mobile_number)}
                  aria-describedby={errors.mobile_number ? `${mobileId}-err` : undefined}
                  className={`block w-full pl-10 pr-3 py-2.5 bg-white border ${
                    errors.mobile_number ? "border-[#A9442A] ring-1 ring-[#A9442A]" : "border-[#D9C5A3]"
                  } rounded-lg text-sm text-[#3B3028] placeholder-[#8D7B6D] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/30 focus:border-[#8B5E3C] transition`}
                />
              </div>
              {errors.mobile_number && (
                <p id={`${mobileId}-err`} role="alert" className="mt-1.5 text-xs text-[#A9442A] font-medium">
                  {errors.mobile_number.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={passwordId}
                className="block text-xs font-semibold text-[#3B3028] uppercase tracking-wider mb-1.5"
              >
                Password <span className="text-[#8B5E3C]">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8D7B6D]">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  id={passwordId}
                  type={showPassword ? "text" : "password"}
                  {...register("password")}
                  placeholder="Enter administrator password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? `${passwordId}-err` : undefined}
                  className={`block w-full pl-10 pr-10 py-2.5 bg-white border ${
                    errors.password ? "border-[#A9442A] ring-1 ring-[#A9442A]" : "border-[#D9C5A3]"
                  } rounded-lg text-sm text-[#3B3028] placeholder-[#8D7B6D] focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]/30 focus:border-[#8B5E3C] transition`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6E5D50] hover:text-[#3B3028] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              {errors.password && (
                <p id={`${passwordId}-err`} role="alert" className="mt-1.5 text-xs text-[#A9442A] font-medium">
                  {errors.password.message}
                </p>
              )}
            </div>

            <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
              {!isSubmitting && <KeyRound className="w-4 h-4" aria-hidden="true" />}
              <span>{isSubmitting ? "Authenticating Session..." : "Secure Admin Sign In"}</span>
            </Button>
          </form>

          {/* Quick Demo Credentials Bar */}
          <div className="pt-5 border-t border-[#D9C5A3]">
            <p className="text-xs text-[#6E5D50] text-center mb-3">Pre-seeded Test Credentials:</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleFillDemo("9999999999", "Admin@12345")}
                className="bg-white hover:bg-[#EDE3D2] border border-[#D9C5A3] rounded-lg p-2.5 text-left transition cursor-pointer min-w-0"
              >
                <div className="font-semibold text-[#8B5E3C] break-words">Super Admin</div>
                <div className="font-mono text-[11px] text-[#6E5D50] truncate">9999999999</div>
              </button>
              <button
                type="button"
                onClick={() => handleFillDemo("8888888888", "Reviewer@12345")}
                className="bg-white hover:bg-[#EDE3D2] border border-[#D9C5A3] rounded-lg p-2.5 text-left transition cursor-pointer min-w-0"
              >
                <div className="font-semibold text-[#5C6B45] break-words">Reviewer Admin</div>
                <div className="font-mono text-[11px] text-[#6E5D50] truncate">8888888888</div>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 text-center text-xs">
          <Link to="/" className="text-[#D9C5A3] hover:text-[#F5EFE3] transition">
            ← Return to Public Candidate Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
