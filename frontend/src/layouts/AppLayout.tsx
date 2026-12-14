import { useState, useEffect, useRef } from "react";
import { Link, Outlet, useNavigate, useLocation } from "react-router-dom";
import type { User } from "../types";
import { logoutUser } from "../api";
import TrackStatusModal from "../components/TrackStatusModal";
import HowToApplyVideoModal from "../components/HowToApplyVideoModal";
import {
  Menu,
  X,
  LogOut,
  User as UserIcon,
  PhoneCall,
  HelpCircle,
  ChevronDown,
  PlayCircle,
  ShieldCheck,
} from "lucide-react";

type TextScale = "sm" | "md" | "lg";

export interface AppOutletContext {
  openTrackModal: () => void;
}

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [portalDropdownOpen, setPortalDropdownOpen] = useState(false);
  const [helpPopoverOpen, setHelpPopoverOpen] = useState(false);
  const [howToApplyOpen, setHowToApplyOpen] = useState(false);
  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [textScale, setTextScale] = useState<TextScale>(() => {
    return (localStorage.getItem("portal_text_scale") as TextScale) || "md";
  });

  const dropdownRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (textScale === "sm") root.style.fontSize = "15px";
    else if (textScale === "lg") root.style.fontSize = "18px";
    else root.style.fontSize = "16px";
    localStorage.setItem("portal_text_scale", textScale);
  }, [textScale]);

  useEffect(() => {
    setPortalDropdownOpen(false);
    setHelpPopoverOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!portalDropdownOpen && !helpPopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPortalDropdownOpen(false);
      }
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) {
        setHelpPopoverOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPortalDropdownOpen(false);
        setHelpPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [portalDropdownOpen, helpPopoverOpen]);

  const token = localStorage.getItem("token");
  const userJson = localStorage.getItem("user");
  let user: User | null = null;
  try {
    if (userJson) user = JSON.parse(userJson);
  } catch {
    user = null;
  }

  const logout = async () => {
    try {
      await logoutUser();
    } catch {
      // ignore
    }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const isAdminUser = user?.role === "SUPER_ADMIN" || user?.role === "REVIEWER_ADMIN";

  const navLinks = [
    { to: "/", label: "Overview" },
    { to: "/categories", label: "Training trades" },
    { to: "/#who-can-apply", label: "Eligibility" },
    { to: "#how-to-apply", label: "How to apply" },
    { to: "#track-modal", label: "Track status" },
    ...(token
      ? [
          {
            to: isAdminUser ? "/admin" : "/dashboard",
            label: isAdminUser ? "Admin Console" : "My portal",
          },
        ]
      : []),
  ];

  const isActive = (path: string) => {
    if (path === "#how-to-apply") {
      return howToApplyOpen;
    }
    if (path === "#track-modal") {
      return location.pathname.startsWith("/track");
    }
    if (path.startsWith("/#")) {
      return location.pathname === "/" && location.hash === path.replace("/", "");
    }
    return location.pathname === path && !location.hash;
  };

  const handleNavClick = (to: string) => {
    setMobileMenuOpen(false);
    if (to === "#how-to-apply") {
      setHowToApplyOpen(true);
      return;
    }
    if (to === "#track-modal") {
      setTrackModalOpen(true);
      return;
    }
    if (to === "/") {
      window.scrollTo({ top: 0, behavior: location.pathname === "/" ? "smooth" : "auto" });
      return;
    }
    if (to.startsWith("/#")) {
      const hash = to.replace("/", "");
      if (location.pathname !== "/") {
        navigate(to);
        setTimeout(() => {
          document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
        }, 120);
      } else {
        document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  const isHomePage = location.pathname === "/";
  const shellWidthCls = isHomePage
    ? "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
    : "w-full px-4 sm:px-6 lg:px-8 xl:px-10";

  return (
    <div className="min-h-screen bg-[#F5EFE3] flex flex-col font-sans text-[#3B3028]">
      {/* Slim Deep Earth Top Strip */}
      <div className="bg-[#2A211B] text-[#D9C5A3] text-[11px] py-1.5 border-b border-[#3B3028]">
        <div className={`${shellWidthCls} flex flex-wrap items-center justify-between gap-2`}>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#F5EFE3]">
              Manipur Handloom &amp; Handicrafts Development Corporation Ltd.
            </span>
            <span className="text-[#8D7B6D] hidden sm:inline">|</span>
            <span className="text-[#D9C5A3]/85 hidden sm:inline">Paona Bazar, Imphal 795001</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-[#D9C5A3]">
              <PhoneCall className="w-3 h-3 text-[#D9C5A3]" aria-hidden="true" />
              <span>
                Help &amp; support: <strong className="text-[#F5EFE3]">0385-245 1495</strong>
              </span>
            </span>

            <span className="text-[#6E5D50] hidden sm:inline">|</span>

            <div className="hidden sm:flex items-center gap-1" role="group" aria-label="Text size adjustment">
              {(["sm", "md", "lg"] as TextScale[]).map((size, idx) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={textScale === size}
                  aria-label={size === "sm" ? "Decrease text size" : size === "lg" ? "Increase text size" : "Default text size"}
                  onClick={() => setTextScale(size)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                    textScale === size
                      ? "bg-[#8B5E3C] text-[#F5EFE3]"
                      : "bg-[#3B3028] text-[#D9C5A3] hover:bg-[#5C6B45]"
                  }`}
                >
                  {idx === 0 ? "A-" : idx === 1 ? "A" : "A+"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Header */}
      <header
        className={`sticky top-0 z-40 bg-[#FAF6EE]/95 backdrop-blur-md transition-shadow duration-200 border-b border-[#D9C5A3] ${
          scrolled ? "shadow-sm" : ""
        }`}
      >
        <div className={`${shellWidthCls} h-16 sm:h-[72px] flex items-center justify-between gap-4`}>
          <Link
            to="/"
            onClick={() => {
              setMobileMenuOpen(false);
              window.scrollTo({ top: 0, behavior: location.pathname === "/" ? "smooth" : "auto" });
            }}
            className="flex items-center gap-3 shrink-0"
          >
            <img
              src="/mhhdcl-logo.png"
              alt="Manipur Handloom and Handicrafts Development Corporation Ltd."
              className="h-11 sm:h-12 w-auto object-contain shrink-0"
            />
            <div className="leading-tight">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#5C6B45] tracking-[0.14em] uppercase">
                MHHDCL
              </div>
              <div className="text-xs sm:text-[13px] font-bold text-[#3B3028] tracking-tight leading-snug max-w-[200px] sm:max-w-[260px]">
                Manipur Handloom &amp; Handicrafts Development Corp. Ltd.
              </div>
            </div>
          </Link>

          {/* Center Navigation Links */}
          <nav className="hidden lg:flex items-center gap-4 xl:gap-7" aria-label="Main navigation">
            {navLinks.map((link) =>
              link.to === "#track-modal" || link.to === "#how-to-apply" ? (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => handleNavClick(link.to)}
                  className={`text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                    isActive(link.to)
                      ? "text-[#8B5E3C] font-semibold underline decoration-[#8B5E3C] underline-offset-8"
                      : "text-[#3B3028] hover:text-[#8B5E3C]"
                  }`}
                >
                  {link.label}
                </button>
              ) : link.to.startsWith("/#") ? (
                <a
                  key={link.to}
                  href={link.to}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(link.to);
                  }}
                  className={`text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                    isActive(link.to)
                      ? "text-[#8B5E3C] font-semibold underline decoration-[#8B5E3C] underline-offset-8"
                      : "text-[#3B3028] hover:text-[#8B5E3C]"
                  }`}
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`text-sm font-medium transition whitespace-nowrap ${
                    isActive(link.to)
                      ? "text-[#8B5E3C] font-semibold underline decoration-[#8B5E3C] underline-offset-8"
                      : "text-[#3B3028] hover:text-[#8B5E3C]"
                  }`}
                >
                  {link.label}
                </Link>
              )
            )}
          </nav>

          {/* Right Controls */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0 relative">
            <div ref={helpRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setHelpPopoverOpen((o) => !o);
                  setPortalDropdownOpen(false);
                }}
                aria-haspopup="dialog"
                aria-expanded={helpPopoverOpen}
                aria-label="Help and assistance"
                title="Help & Assistance"
                className="w-9 h-9 rounded-full border border-[#D9C5A3] bg-white flex items-center justify-center text-[#6E5D50] hover:text-[#3B3028] hover:border-[#8B5E3C] transition cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
              </button>

              {helpPopoverOpen && (
                <div
                  role="dialog"
                  aria-label="Help and Assistance"
                  className="absolute right-0 mt-2 w-72 bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl shadow-xl p-4 z-50 text-left space-y-3 animate-modal-in"
                >
                  <div className="flex items-center justify-between border-b border-[#E9DEC8] pb-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5C6B45]">
                      Help &amp; Assistance
                    </span>
                    <button
                      type="button"
                      onClick={() => setHelpPopoverOpen(false)}
                      aria-label="Close help popover"
                      className="p-1 rounded-md text-[#6E5D50] hover:text-[#3B3028] hover:bg-[#EDE3D2] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-1 text-xs text-[#6E5D50]">
                    <div className="font-semibold text-[#3B3028] flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                      <span>Imphal Head Office Helpline</span>
                    </div>
                    <div className="font-serif text-lg font-bold text-[#3B3028] select-all">
                      0385-245 1495
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      Governor Road, Paona Bazar, Imphal 795001
                      <br />
                      Hours: 9:30 AM to 6:00 PM (Mon – Sat)
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#E9DEC8] flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHelpPopoverOpen(false);
                        setHowToApplyOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#F5EFE3] bg-[#8B5E3C] hover:bg-[#734C30] transition cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Watch How to Apply Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHelpPopoverOpen(false);
                        setTrackModalOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#3B3028] bg-white hover:bg-[#EDE3D2] border border-[#D9C5A3] transition cursor-pointer"
                    >
                      <span>Track Application Status</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {token ? (
              <>
                {isAdminUser ? (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-[#EFE7D6] text-[#3B3028] border border-[#D9C5A3] transition shadow-sm whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#8B5E3C]" aria-hidden="true" />
                    <span>Admin Console</span>
                  </Link>
                ) : (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-[#EFE7D6] text-[#3B3028] border border-[#D9C5A3] transition shadow-sm whitespace-nowrap"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#5C6B45]" aria-hidden="true" />
                    <span>{user?.full_name?.split(" ")[0] || user?.mobile_number || "My Account"}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#8B5E3C] bg-[#F3EAE2] hover:bg-[#E4D0BA] border border-[#D9C5A3] transition cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <div ref={dropdownRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={portalDropdownOpen}
                  onClick={() => {
                    setPortalDropdownOpen((o) => !o);
                    setHelpPopoverOpen(false);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-[#F5EFE3] bg-[#8B5E3C] hover:bg-[#734C30] border border-[#734C30] shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  <span>Login / Sign Up</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${portalDropdownOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {portalDropdownOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-44 bg-[#FAF6EE] border border-[#D9C5A3] rounded-xl shadow-lg py-1.5 z-50 animate-modal-in"
                  >
                    <Link
                      role="menuitem"
                      to="/login"
                      onClick={() => setPortalDropdownOpen(false)}
                      className="block px-4 py-2.5 text-sm font-semibold text-[#3B3028] hover:bg-[#EDE3D2] transition"
                    >
                      Login
                    </Link>
                    <Link
                      role="menuitem"
                      to="/register"
                      onClick={() => setPortalDropdownOpen(false)}
                      className="block px-4 py-2.5 text-sm font-semibold text-[#8B5E3C] hover:bg-[#EDE3D2] transition border-t border-[#E9DEC8]"
                    >
                      Sign Up
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg text-[#3B3028] hover:bg-[#EDE3D2] border border-[#D9C5A3] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden bg-[#FAF6EE] border-t border-[#D9C5A3] px-4 py-4 space-y-2 shadow-lg"
          >
            {navLinks.map((link) =>
              link.to === "#track-modal" || link.to === "#how-to-apply" ? (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => handleNavClick(link.to)}
                  className="w-full text-left block px-4 py-2.5 rounded-lg text-sm font-medium text-[#3B3028] hover:bg-[#EDE3D2] cursor-pointer"
                >
                  {link.label}
                </button>
              ) : link.to.startsWith("/#") ? (
                <a
                  key={link.to}
                  href={link.to}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(link.to);
                  }}
                  className="block px-4 py-2.5 rounded-lg text-sm font-medium text-[#3B3028] hover:bg-[#EDE3D2]"
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-4 py-2.5 rounded-lg text-sm font-medium text-[#3B3028] hover:bg-[#EDE3D2]"
                >
                  {link.label}
                </Link>
              )
            )}
            <div className="pt-2 border-t border-[#D9C5A3] space-y-2">
              {token ? (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm font-semibold text-[#8B5E3C] hover:bg-[#EDE3D2] rounded-lg cursor-pointer"
                >
                  Sign Out ({user?.mobile_number})
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-center py-2.5 rounded-lg text-xs font-semibold text-[#F5EFE3] bg-[#8B5E3C]"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-center py-2.5 rounded-lg text-xs font-semibold text-[#3B3028] border border-[#D9C5A3] bg-white"
                  >
                    Sign Up
                  </Link>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full bg-[#F5EFE3] ${isHomePage ? "" : `${shellWidthCls} py-6 sm:py-8`}`}
      >
        <Outlet context={{ openTrackModal: () => setTrackModalOpen(true) } satisfies AppOutletContext} />
      </main>

      <TrackStatusModal
        isOpen={trackModalOpen}
        onClose={() => setTrackModalOpen(false)}
      />

      <HowToApplyVideoModal
        isOpen={howToApplyOpen}
        onClose={() => setHowToApplyOpen(false)}
      />

      {/* Deep Earth Footer */}
      <footer className="bg-[#2A211B] text-[#D9C5A3] text-sm border-t border-[#3B3028]">
        <div className={`${shellWidthCls} py-12`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-[#F5EFE3] font-bold text-base leading-snug">
                <span className="bg-[#FAF6EE] rounded-xl px-2 py-1.5 shadow-sm shrink-0 inline-flex items-center justify-center border border-[#D9C5A3]">
                  <img src="/mhhdcl-logo.png" alt="MHHDCL" className="h-10 w-auto object-contain" />
                </span>
                <span className="font-serif text-lg">
                  Manipur Handloom &amp; Handicrafts Development Corporation Ltd.
                </span>
              </div>
              <p className="text-[#D9C5A3]/85 text-xs sm:text-sm leading-relaxed">
                Registration and admission portal operated by Manipur Handloom &amp; Handicrafts Development Corporation Ltd. (MHHDC) for residential skill training programmes conducted under the PM VIKAS Scheme.
              </p>
            </div>

            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5EFE3] mb-3">
                Quick Links
              </h4>
              <ul className="space-y-2 text-sm text-[#D9C5A3]">
                <li>
                  <Link to="/categories" className="hover:text-[#F5EFE3] transition">
                    Training Courses
                  </Link>
                </li>
                <li>
                  <Link to="/apply" className="hover:text-[#F5EFE3] transition">
                    Apply for Training
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="hover:text-[#F5EFE3] transition">
                    My Submitted Applications
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-[#F5EFE3] transition">
                    Login / Sign Up
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5EFE3] mb-3 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#D9C5A3]" aria-hidden="true" />
                <span>Need Assistance?</span>
              </h4>
              <p className="text-sm text-[#D9C5A3] mb-2">
                Imphal Head Office:
                <strong className="block font-serif text-[#F5EFE3] text-xl mt-0.5">
                  0385-245 1495
                </strong>
              </p>
              <p className="text-xs text-[#D9C5A3]/80 leading-relaxed">
                Governor Road, Paona Bazar, Imphal 795001
                <br />
                Hours: 9:30 AM to 6:00 PM (Monday – Saturday)
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-[#3B3028] flex flex-col sm:flex-row items-center justify-between text-xs text-[#D9C5A3]/75 gap-3">
            <div>© 2026 Manipur Handloom and Handicrafts Development Corporation Ltd. All Rights Reserved.</div>
            <div className="flex gap-5">
              <Link to="/categories" className="hover:text-[#F5EFE3]">
                Courses
              </Link>
              <Link to="/apply" className="hover:text-[#F5EFE3]">
                Apply
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
