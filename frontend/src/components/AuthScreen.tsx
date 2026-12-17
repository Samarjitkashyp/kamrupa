import React, { useMemo, useState } from 'react';
import { authApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const STEP_META = [
  { step: 1, title: 'Photo & Name', subtitle: 'Add your profile photo and full name' },
  { step: 2, title: 'Personal', subtitle: 'Gender, nationality, and city' },
  { step: 3, title: 'Location', subtitle: 'State, country, and mobile number' },
  { step: 4, title: 'Account', subtitle: 'Email, postal code, and password' },
] as const;

const GENDERS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'] as const;

function buildAutoUsername(fullName: string, salt: string): string {
  const firstWord = fullName.trim().split(/\s+/)[0] || '';
  const cleaned = firstWord.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const prefix = cleaned.length >= 2 ? cleaned.slice(0, 2) : (cleaned + 'us').slice(0, 2);
  return `${prefix}_${salt}`;
}

function makeSalt(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function AuthScreen() {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const [isRegister, setIsRegister] = useState(false);
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // 4-step Registration state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [usernameSalt, setUsernameSalt] = useState(() => makeSalt());

  const [gender, setGender] = useState('Male');
  const [nationality, setNationality] = useState('');
  const [city, setCity] = useState('');

  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');

  const [email, setEmail] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const generatedUsername = useMemo(
    () => buildAutoUsername(fullName, usernameSalt),
    [fullName, usernameSalt],
  );

  const switchMode = (registerMode: boolean) => {
    setIsRegister(registerMode);
    setStep(1);
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(loginUsername.trim(), loginPassword);
      showToast('Welcome back to Kamrupa');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingAvatar(true);
    try {
      const res = await authApi.uploadAvatar(file);
      setAvatarUrl(res.url);
      showToast('Profile photo uploaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload photo');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleNextStep = () => {
    setError(null);
    if (step === 1) {
      if (!fullName.trim()) {
        setError('Please enter your full name to continue.');
        return;
      }
    } else if (step === 2) {
      if (!nationality.trim() || !city.trim()) {
        setError('Please enter both your nationality and city.');
        return;
      }
    } else if (step === 3) {
      if (!stateName.trim() || !country.trim() || !mobileNumber.trim()) {
        setError('Please fill in your state, country, and mobile number.');
        return;
      }
    }
    setStep((prev) => Math.min(4, prev + 1));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !postalCode.trim() || password.length < 6) {
      setError('Please provide a valid email, postal code, and password (min 6 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const created = await register({
        full_name: fullName.trim(),
        username: generatedUsername,
        email: email.trim(),
        password,
        avatar_url: avatarUrl,
        gender,
        nationality: nationality.trim(),
        city: city.trim(),
        state: stateName.trim(),
        country: country.trim(),
        mobile_number: mobileNumber.trim(),
        postal_code: postalCode.trim(),
      });
      showToast(`Account created! Your username is @${created.username}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const activeMeta = STEP_META[step - 1];

  return (
    <div
      className="min-h-screen relative overflow-hidden bg-slate-950 bg-cover bg-center bg-no-repeat flex flex-col justify-between"
      style={{ backgroundImage: "url('/auth-bg.jpg')" }}
    >
      {/* Dark Overlay Gradient */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/80 via-slate-900/65 to-slate-950/80 backdrop-blur-[1px]" />
      <div className="pointer-events-none absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full bg-gradient-to-br from-[#1877f2]/20 via-transparent to-transparent blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 w-[540px] h-[540px] rounded-full bg-gradient-to-tr from-[#ec4899]/15 via-[#8b5cf6]/15 to-transparent blur-3xl" />

      {/* Subtle Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-6 pt-6 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl ig-fb-grad flex items-center justify-center text-white font-extrabold text-xl shadow-md">
            K
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-white drop-shadow-sm">
            kamrupa
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-white/90">
          <span className="px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20">
            Social · Stories · Analytics
          </span>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center flex-1">
        {/* Left Brand & Value Proposition */}
        <div className="lg:col-span-6 space-y-7 text-center lg:text-left">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-white tracking-tight leading-[1.15] drop-shadow-sm">
              Where communities, stories, and creators connect.
            </h1>
            <p className="text-base sm:text-lg text-slate-200 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Share moments with friends, manage Pages and Groups, and track your post reach from one clean workspace.
            </p>
          </div>

          <div className="space-y-3.5 max-w-lg mx-auto lg:mx-0 text-left">
            <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/92 backdrop-blur-md border border-white/30 shadow-lg">
              <span className="w-10 h-10 rounded-lg bg-[#e7f3ff] text-[#1877f2] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </span>
              <div>
                <div className="text-[15px] font-bold text-[#050505]">Profiles, Pages &amp; Groups</div>
                <div className="text-[13px] text-[#65676b]">Build communities, share media, and connect with people nearby.</div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/92 backdrop-blur-md border border-white/30 shadow-lg">
              <span className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </span>
              <div>
                <div className="text-[15px] font-bold text-[#050505]">Professional Analytics</div>
                <div className="text-[13px] text-[#65676b]">View day, week, month, and location-wise insights on every post.</div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/92 backdrop-blur-md border border-white/30 shadow-lg">
              <span className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </span>
              <div>
                <div className="text-[15px] font-bold text-[#050505]">Stories, Reels &amp; Messenger</div>
                <div className="text-[13px] text-[#65676b]">Create 24-hour stories, share reels, and message friends directly.</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6 w-full max-w-[480px] mx-auto">
          <div className="bg-white rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.08)] border border-[#dddfe2] p-6 sm:p-7 space-y-5">
            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#f0f2f5] gap-1">
              <button
                type="button"
                onClick={() => switchMode(false)}
                className={`py-2.5 rounded-lg text-sm font-bold transition ${
                  !isRegister
                    ? 'bg-white text-[#1877f2] shadow-xs'
                    : 'text-[#65676b] hover:text-[#050505]'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => switchMode(true)}
                className={`py-2.5 rounded-lg text-sm font-bold transition ${
                  isRegister
                    ? 'bg-white text-[#1877f2] shadow-xs'
                    : 'text-[#65676b] hover:text-[#050505]'
                }`}
              >
                Create Account
              </button>
            </div>

            {!isRegister ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1.5">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Enter username or email address"
                    className="w-full px-4 py-3 rounded-lg border border-[#dddfe2] text-[15px] text-[#050505] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-4 py-3 pr-16 rounded-lg border border-[#dddfe2] text-[15px] text-[#050505] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#65676b] hover:text-[#050505]"
                    >
                      {showLoginPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-60 text-white font-bold text-[15px] shadow-xs transition"
                >
                  {submitting ? 'Logging in...' : 'Log In to Kamrupa'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-5">
                {/* Wizard Header & Progress */}
                <div className="space-y-2.5 pb-3 border-b border-[#e4e6eb]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-[#050505] leading-tight">
                        {activeMeta.title}
                      </h2>
                      <p className="text-xs text-[#65676b] mt-0.5">
                        {activeMeta.subtitle}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#e7f3ff] text-[#1877f2] text-xs font-bold shrink-0">
                      Step {step} / 4
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {STEP_META.map((s) => (
                      <div
                        key={s.step}
                        className={`h-1.5 rounded-full transition-colors ${
                          s.step <= step ? 'bg-[#1877f2]' : 'bg-[#e4e6eb]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Step 1: Profile Image + Full Name + Auto Username */}
                {step === 1 && (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center gap-2">
                      <label className="relative w-24 h-24 rounded-full border-2 border-dashed border-[#ced0d4] hover:border-[#1877f2] bg-[#f0f2f5] overflow-hidden flex items-center justify-center cursor-pointer transition">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt="Profile preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-[#65676b]">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <span className="text-[11px] font-semibold">
                              {uploadingAvatar ? 'Uploading...' : 'Add photo'}
                            </span>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleAvatarUpload(e)}
                        />
                      </label>
                      <div className="flex items-center gap-3 text-xs font-semibold">
                        <label className="text-[#1877f2] hover:underline cursor-pointer">
                          {avatarUrl ? 'Change photo' : 'Upload profile photo'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleAvatarUpload(e)}
                          />
                        </label>
                        {avatarUrl && (
                          <button
                            type="button"
                            onClick={() => setAvatarUrl(null)}
                            className="text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Samarjit Kashyap"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#f0f2f5] border border-[#e4e6eb]">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#65676b]">
                          Auto-generated unique username
                        </div>
                        <div className="text-[15px] font-bold text-[#1877f2] truncate">
                          @{generatedUsername}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUsernameSalt(makeSalt())}
                        className="px-2.5 py-1 rounded-md bg-white hover:bg-[#e4e6eb] border border-[#dddfe2] text-xs font-semibold text-[#050505] shrink-0 transition"
                      >
                        Refresh
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2: Gender, Nationality, City */}
                {step === 2 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1.5">
                        Gender
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {GENDERS.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGender(g)}
                            className={`px-3 py-2.5 rounded-lg border text-sm font-semibold text-left transition ${
                              gender === g
                                ? 'border-[#1877f2] bg-[#e7f3ff]/60 text-[#1877f2]'
                                : 'border-[#dddfe2] bg-white text-[#050505] hover:bg-[#f0f2f5]'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        Nationality
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={nationality}
                        onChange={(e) => setNationality(e.target.value)}
                        placeholder="e.g. Indian"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Guwahati"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                      />
                    </div>
                  </div>
                )}

                {/* Step 3: State, Country, Mobile Number */}
                {step === 3 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#050505] mb-1">
                          State
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          placeholder="e.g. Assam"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#050505] mb-1">
                          Country
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          placeholder="e.g. India"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        maxLength={30}
                        value={mobileNumber}
                        onChange={(e) => setMobileNumber(e.target.value)}
                        placeholder="e.g. +91 98765 43210"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                      />
                    </div>
                  </div>
                )}

                {/* Step 4: Email Address, Postal Code, Password */}
                {step === 4 && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        Postal Code
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={20}
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder="e.g. 781001"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#050505] mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create password (min 6 characters)"
                          className="w-full px-3.5 py-2.5 pr-16 rounded-lg border border-[#dddfe2] text-[15px] focus:outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#65676b] hover:text-[#050505]"
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {error && (
                  <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                {/* Navigation Buttons */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  {step > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setStep((s) => Math.max(1, s - 1));
                      }}
                      className="px-5 py-2.5 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm transition"
                    >
                      Back
                    </button>
                  ) : (
                    <div />
                  )}

                  {step < 4 ? (
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="px-6 py-2.5 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white font-bold text-sm transition"
                    >
                      Next Step
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-2.5 rounded-lg bg-[#42b72a] hover:bg-[#36a420] disabled:opacity-60 text-white font-bold text-sm transition"
                    >
                      {submitting ? 'Creating Account...' : 'Create Account'}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 pb-5 text-center lg:text-left text-xs text-slate-300">
        Kamrupa · Community &amp; Creator Platform
      </footer>
    </div>
  );
}
