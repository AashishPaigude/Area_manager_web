import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  MapPin,
  Layers,
  CalendarCheck,
  AlertCircle,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { clearAuthStorage, setStoredUserIdentity, UserIdentity } from "@/lib/auth";
import api from "@/services/api";

const FEATURE_CARDS = [
  {
    id: 1,
    title: "Duty\nManagement",
    icon: ShieldCheck,
  },
  {
    id: 2,
    title: "Field\nTracking",
    icon: MapPin,
  },
  {
    id: 3,
    title: "Visits &\nChecklists",
    icon: Layers,
  },
  {
    id: 4,
    title: "Visit\nPlanning",
    icon: CalendarCheck,
  },
];

export default function Login() {
  const navigate = useNavigate();

  // Authentication & form states
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [rememberMe, setRememberMe] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize from rememberMe only if user previously checked Remember
  useEffect(() => {
    const isRemembered = localStorage.getItem("vigilo_remember_flag") === "true";
    if (isRemembered) {
      const savedUser = localStorage.getItem("vigilo_remember_user");
      if (savedUser) {
        setUsername(savedUser);
        setRememberMe(true);
      }
    }
  }, []);

  // Lock window scroll completely so the page fits 100% with zero scrollbars
  useEffect(() => {
    const origHtmlOverflow = document.documentElement.style.overflow;
    const origBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = origHtmlOverflow;
      document.body.style.overflow = origBodyOverflow;
    };
  }, []);

  // Sync Remember functionality across refresh
  useEffect(() => {
    if (rememberMe && username) {
      localStorage.setItem("vigilo_remember_user", username);
      localStorage.setItem("vigilo_remember_flag", "true");
    } else if (!rememberMe) {
      localStorage.removeItem("vigilo_remember_user");
      localStorage.removeItem("vigilo_remember_flag");
    }
  }, [rememberMe, username]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedUser = username.trim();

    if (!trimmedUser) {
      setErrorMsg("Please enter your User ID.");
      return;
    }
    if (!password) {
      setErrorMsg("Please enter your Password.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await api.post("/api/v1/auth/login", {
        username: trimmedUser,
        password: password,
      });

      const { user: userCtx, access_token } = response.data;
      if (!access_token || typeof access_token !== "string") {
        throw new Error("Authentication server did not return a valid access token.");
      }
      const roleStr =
        typeof userCtx.app_role === "object"
          ? userCtx.app_role.value
          : String(userCtx.app_role);

      const targetIdentity: UserIdentity = {
        user_id: userCtx.user_id,
        name: userCtx.name,
        app_role: roleStr,
        branch_oid: userCtx.branch_oid,
        branch_name: userCtx.branch_name || null,
      };

      clearAuthStorage();
      setStoredUserIdentity(targetIdentity);
      sessionStorage.setItem("access_token", access_token);

      setTimeout(() => {
        setIsSubmitting(false);
        navigate("/dashboard");
      }, 250);
    } catch (err: any) {
      setIsSubmitting(false);
      const httpStatus = err?.response?.status;
      if (httpStatus === 401) {
        setErrorMsg("Invalid User ID or Password. Please verify your credentials.");
      } else if (httpStatus === 403) {
        setErrorMsg("Your account is deactivated. Please contact your administrator.");
      } else {
        setErrorMsg("Login unsuccessful. Please check your credentials and try again.");
      }
    }
  };

  return (
    <div
      className="login-screen-locked fixed inset-0 h-screen w-screen max-h-screen max-w-full flex flex-col justify-between overflow-hidden font-sans select-none"
      style={{ colorScheme: "dark" }}
    >
      {/* 1. Full-Screen Cinematic Background Image (Original Approved Single Officer & Campus, No Wave) */}
      <div
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat pointer-events-none"
        style={{
          backgroundImage: `url('/vigilo_clean_background.jpg')`,
        }}
      />

      {/* 2. Deep Dark Navy Gradient Overlay on LEFT SIDE ONLY (matches approved reference: deepest at left edge behind text, smoothly fades to transparent before guard) */}
      <div
        className="fixed inset-y-0 left-0 w-full z-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, rgba(1,8,22,0.98) 0%, rgba(1,8,22,0.96) 24%, rgba(2,11,28,0.90) 32%, rgba(3,15,36,0.60) 40%, rgba(4,18,42,0.20) 46%, rgba(4,18,42,0.04) 52%, transparent 58%)",
        }}
      />

      {/* 3. Top Navigation & Header Row (Branding moved down 1cm, toggle removed) */}
      <header className="relative z-20 w-full max-w-[1520px] mx-auto px-6 sm:px-12 lg:px-16 pt-[calc(1.25rem+1cm)] sm:pt-[calc(1.75rem+1cm)] flex items-center justify-between shrink-0">
        {/* VIGILO M Upper-Left Branding */}
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-[#071328] border-2 border-[#00E5FF] shadow-[0_0_20px_rgba(0,229,255,0.6)] p-1.5 flex items-center justify-center shrink-0">
            <img
              src="/vigilo_logo.png"
              alt="Vigilo M Logo"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="h-8 w-[1px] bg-slate-600/50 mx-0.5 hidden sm:block" />
          <div className="flex flex-col">
            <span className="text-2xl sm:text-[1.65rem] font-black tracking-wider text-white leading-none">
              VIGILO <span className="text-[#00E5FF]">M</span>
            </span>
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.25em] text-[#00E5FF] mt-1.5">
              VIGILO MANAGER
            </span>
          </div>
        </div>
      </header>

      {/* 4. Main Body: Left Hero + Right Large Login Card (Aligned to Baseline with Approved Spacing) */}
      <main className="relative z-20 w-full max-w-[1520px] mx-auto px-6 sm:px-12 lg:px-16 pt-2 pb-14 sm:pb-16 lg:pb-20 my-auto flex flex-col lg:flex-row items-end justify-between gap-8 lg:gap-12 flex-1 min-h-0">
        {/* ========================================================== */}
        {/* LEFT SECTION: Heading, Description & Shorter Feature Cards  */}
        {/* ========================================================== */}
        <div className="w-full lg:w-7/12 flex flex-col justify-end text-left">
          {/* Main Headings */}
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-[2.65rem] font-black text-white tracking-tight leading-[1.14] drop-shadow-lg">
            Field Operations <br />
            <span className="text-[#00E5FF]">Command Center</span>
          </h1>

          {/* Cyan Underline Bar */}
          <div className="w-12 h-1 bg-[#00E5FF] rounded-full mt-2.5 mb-3.5 shadow-[0_0_10px_#00E5FF]" />

          {/* Single-line Description */}
          <p className="text-xs sm:text-[13px] text-slate-200/90 font-normal leading-relaxed">
            Plan, track and oversee security operations across sites.
          </p>

          {/* Four Shorter Compact Feature Cards in ONE Horizontal Row */}
          <div className="flex items-center gap-2.5 sm:gap-3 mt-8 sm:mt-12 lg:mt-16 max-w-xl">
            {FEATURE_CARDS.map((card) => {
              const IconComponent = card.icon;
              return (
                <div
                  key={card.id}
                  className="group relative w-[76px] h-[58px] sm:w-[84px] sm:h-[62px] lg:w-[90px] lg:h-[66px] rounded-xl bg-[#061426]/75 border border-[#00E5FF]/40 hover:border-[#00E5FF] backdrop-blur-md shadow-lg transition-all duration-200 hover:-translate-y-0.5 flex flex-col items-center justify-center p-1.5 text-center overflow-hidden shrink-0"
                >
                  {/* Icon */}
                  <IconComponent className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-[#00E5FF] mb-1 group-hover:scale-105 transition-transform duration-200" />

                  {/* Feature Title (2 lines) */}
                  <span className="text-[9.5px] sm:text-[10px] font-semibold text-white/95 leading-tight whitespace-pre-line tracking-tight">
                    {card.title}
                  </span>

                  {/* Bottom Cyan Glowing Bar */}
                  <div className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#00E5FF] rounded-full shadow-[0_0_8px_#00E5FF]" />
                </div>
              );
            })}
          </div>
        </div>

        {/* ========================================================== */}
        {/* RIGHT SECTION: LOGIN CARD SHIFTED 0.5 CM TO LEFT           */}
        {/* ========================================================== */}
        <div className="w-full lg:w-5/12 max-w-[385px] 2xl:max-w-[448px] mx-auto lg:mx-0 flex justify-center lg:justify-end lg:-translate-x-[0.5cm]">
          <div className="relative w-full">
            {/* Original Approved Large Dark Navy Glass Card with Bright Cyan Border & Outer Glow */}
            <div className="relative rounded-[28px] p-7 sm:p-8 2xl:p-9.5 bg-[#071328]/85 border-2 border-[#00E5FF] shadow-[0_0_40px_rgba(0,229,255,0.45)] backdrop-blur-xl transition-all duration-300">
              {/* Card Header: Vigilo M Logo Badge + Login Title */}
              <div className="flex flex-col items-center text-center mb-5 sm:mb-6 2xl:mb-7">
                <div className="h-16 w-16 sm:h-18 sm:w-18 2xl:h-20 2xl:w-20 rounded-2xl bg-[#071328] border-2 border-[#00E5FF] shadow-[0_0_25px_rgba(0,229,255,0.7)] p-2 flex items-center justify-center mb-2.5 2xl:mb-3">
                  <img
                    src="/vigilo_logo.png"
                    alt="Vigilo M Logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <h2 className="text-xl sm:text-2xl 2xl:text-[1.75rem] font-black tracking-tight text-white">
                  VIGILO <span className="text-[#00E5FF]">M</span>
                </h2>
              </div>

              {/* Error Message Alert */}
              {errorMsg && (
                <div className="mb-4 p-2.5 rounded-xl bg-red-950/80 border border-red-500/60 text-red-200 text-xs font-semibold flex items-start gap-2 animate-in fade-in duration-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleLogin} autoComplete="off" className="space-y-4 sm:space-y-4.5 2xl:space-y-5">
                {/* 1. User ID Field */}
                <div className="relative group">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-[#00E5FF] transition-colors pointer-events-none" />
                  <input
                    type="text"
                    autoComplete="off"
                    name="username"
                    required
                    placeholder="User ID"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="login-dark-input w-full bg-[#0c1a2f] border border-slate-700/80 hover:border-slate-500 focus:border-[#00E5FF] focus:ring-1 focus:ring-[#00E5FF] text-white placeholder:text-slate-400 text-sm h-11.5 sm:h-12 pl-10 pr-4 rounded-xl font-normal outline-none transition-all shadow-inner"
                    style={{ colorScheme: "dark", backgroundColor: "#0c1a2f", color: "#ffffff" }}
                  />
                </div>

                {/* 2. Password Field with Eye Toggle */}
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-[#00E5FF] transition-colors pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    name="password"
                    required
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="login-dark-input w-full bg-[#0c1a2f] border border-slate-700/80 hover:border-slate-500 focus:border-[#00E5FF] focus:ring-1 focus:ring-[#00E5FF] text-white placeholder:text-slate-400 text-sm h-11.5 sm:h-12 pl-10 pr-10 rounded-xl font-normal outline-none transition-all shadow-inner"
                    style={{ colorScheme: "dark", backgroundColor: "#0c1a2f", color: "#ffffff" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors focus:outline-none p-1 cursor-pointer"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {/* 3. Remember Checkbox */}
                <div className="flex items-center justify-start pt-1 text-xs">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none text-slate-200 hover:text-white transition-colors">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="login-dark-checkbox h-4 w-4 rounded border border-slate-600 bg-[#0c1a2f] text-[#00E5FF] accent-[#00E5FF] cursor-pointer focus:ring-0"
                      style={{ colorScheme: "dark", accentColor: "#00E5FF", backgroundColor: "#0c1a2f" }}
                    />
                    <span className="font-medium text-slate-200 text-xs sm:text-[13px]">Remember</span>
                  </label>
                </div>

                {/* 4. Blue-to-Cyan Gradient Login Button */}
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-gradient-to-r from-[#0066FF] to-[#00D2FF] hover:from-[#0055DD] hover:to-[#00C0EE] text-white font-extrabold h-11.5 sm:h-12 text-sm 2xl:text-base rounded-xl shadow-[0_0_25px_rgba(0,210,255,0.4)] hover:shadow-[0_0_35px_rgba(0,210,255,0.6)] transition-all duration-200 flex items-center justify-center gap-2 mt-4 2xl:mt-5 cursor-pointer active:scale-[0.99] tracking-wide"
                >
                  {isSubmitting ? (
                    <div className="flex items-center gap-2 font-bold">
                      <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      <span>Logging in...</span>
                    </div>
                  ) : (
                    <span>Login</span>
                  )}
                </Button>
              </form>

              {/* 5. Access Disclaimer Notice */}
              <div className="mt-5 2xl:mt-6 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs text-slate-300 font-medium tracking-tight text-center">
                <Shield className="h-3.5 w-3.5 text-red-500 fill-red-500/20 shrink-0" />
                <span>Authorized Managers & Operations Staff Only</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Subtle bottom padding */}
      <div className="relative z-20 pb-2 shrink-0" />
    </div>
  );
}
