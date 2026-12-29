import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { GraduationCap, ShieldCheck, Sparkles, Lock, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Input, Label } from '../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values) => {
    setSubmitting(true);
    try {
      const user = await login(values.email, values.password);
      toast.success('Welcome back', `Signed in as ${user.name} (${user.role}).`);
      navigate(user.role === 'marketing' ? '/' : '/unauthorized', { replace: true });
    } catch (err) {
      toast.error(
        'Sign in failed',
        err.response?.data?.message || 'Please check your email and password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email, password) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between bg-slate-900 p-12 text-white relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-blue-600/15 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-lg">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">EDMO 360</div>
            <div className="text-xs text-indigo-300">Connected University</div>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
            <Sparkles className="h-3.5 w-3.5" />
            Agentic Admissions &amp; Campaign Intelligence
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight leading-tight">
            Plan, validate, and launch compliant enrollment campaigns in minutes.
          </h1>
          <p className="mt-4 text-sm text-slate-300 leading-relaxed">
            EDMO 360 unites AI-assisted campaign planning, channel budget modeling, Google Gemini
            &amp; offline copy generation, automated higher-ed compliance checks, and immutable audit
            governance in one modern workspace.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { label: 'Channels Modeled', value: '6', desc: 'Paid + Organic + Email' },
              { label: 'Compliance Rules', value: '4', desc: 'Server-side enforced' },
              { label: 'Audit Logging', value: '100%', desc: 'Immutable ledger' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-slate-800 bg-slate-800/40 p-4 backdrop-blur-sm"
              >
                <div className="text-2xl font-bold text-white">{stat.value}</div>
                <div className="mt-0.5 text-xs font-medium text-indigo-300">{stat.label}</div>
                <div className="mt-1 text-[11px] text-slate-400">{stat.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-indigo-400" />
            Role-based access control
          </span>
          <span className="flex items-center gap-1.5">
            <Lock className="h-4 w-4 text-indigo-400" />
            JWT + bcrypt security
          </span>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex lg:col-span-6 xl:col-span-5 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">EDMO 360</div>
              <div className="text-[11px] text-slate-500">Agentic Admissions &amp; Campaign Intelligence</div>
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Sign in to workspace
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Use your Connected University credentials to access EDMO 360.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4"
          >
            <div>
              <Label htmlFor="email" required>
                Email Address
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="marketing@example.edu"
                error={Boolean(errors.email)}
                {...register('email', { required: 'Email address is required.' })}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="password" required>
                Password
              </Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                error={Boolean(errors.password)}
                {...register('password', { required: 'Password is required.' })}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" size="lg" loading={submitting}>
              Sign In
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {/* Demo Credential Quick-Fill */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Demo Accounts</span>
              <span className="text-[10px] text-slate-400">Click to auto-fill</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo('marketing@example.edu', 'Marketing@123')}
                className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-left transition hover:bg-indigo-50"
              >
                <div className="text-xs font-semibold text-indigo-900">Marketing</div>
                <div className="mt-0.5 text-[11px] text-indigo-700 truncate">
                  marketing@example.edu
                </div>
                <div className="text-[10px] text-indigo-500">Full Campaign Access</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('advisor@example.edu', 'Advisor@123')}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition hover:bg-slate-100"
              >
                <div className="text-xs font-semibold text-slate-900">Admissions Advisor</div>
                <div className="mt-0.5 text-[11px] text-slate-600 truncate">
                  advisor@example.edu
                </div>
                <div className="text-[10px] text-slate-500">Restricted (RBAC Demo)</div>
              </button>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-400">
            All metrics and campaign launches operate in simulation mode for evaluation.
          </p>
        </div>
      </div>
    </div>
  );
}
