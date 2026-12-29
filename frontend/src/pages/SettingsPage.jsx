import { useEffect, useState } from 'react';
import { Cpu, ShieldCheck, GraduationCap, CheckCircle2 } from 'lucide-react';
import { systemApi } from '../api/client';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Skeleton,
} from '../components/ui';
import { formatCurrency } from '../lib/utils';

export function SettingsPage() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    systemApi
      .settings()
      .then((res) => setSettings(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const tg = settings?.textGenerator;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-indigo-600" />
              <CardTitle>Institution Profile</CardTitle>
            </div>
            <CardDescription>Workspace identity and operating mode</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Product</span>
              <span className="font-semibold text-slate-900">{settings?.product}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Subtitle</span>
              <span className="font-medium text-slate-800">{settings?.subtitle}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Institution</span>
              <span className="font-semibold text-slate-900">{settings?.institution}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Launch Mode</span>
              <Badge variant="info">Simulation Only (No Live Ad Spend)</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-indigo-600" />
              <CardTitle>TextGenerator Architecture</CardTitle>
            </div>
            <CardDescription>
              Unified interface with offline TemplateGenerator and optional OpenRouter LLM fallback
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Active Provider</span>
              <Badge variant="success" className="capitalize">
                {tg?.activeProvider}
              </Badge>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">OpenRouter API Key</span>
              <Badge variant={tg?.openRouterConfigured ? 'success' : 'neutral'}>
                {tg?.openRouterConfigured ? 'Configured (Server-side)' : 'Not Set — Using Offline Fallback'}
              </Badge>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Configured Model</span>
              <span className="font-mono text-[11px] text-slate-700">{tg?.openRouterModel}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-500">Offline Template Fallback</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Ready
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600" />
            <CardTitle>Active Compliance Rules &amp; Channel Defaults</CardTitle>
          </div>
          <CardDescription>
            Server-enforced policies applied to every asset before approval and launch
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-semibold text-slate-900">Google Headline Limit</div>
              <div className="mt-1 text-slate-600">
                Max {settings?.complianceRules?.googleHeadlineMax} characters
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-semibold text-slate-900">Google Description Limit</div>
              <div className="mt-1 text-slate-600">
                Max {settings?.complianceRules?.googleDescriptionMax} characters
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-semibold text-slate-900">Prohibited Promises</div>
              <div className="mt-1 text-slate-600">
                Admission, scholarship, job, salary &amp; outcome guarantees blocked
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="font-semibold text-slate-900">Email Consent Required</div>
              <div className="mt-1 text-slate-600">
                Mandatory checkbox on registration form
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Channel</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-4 py-2.5 font-semibold">Base CPR / Organic Model</th>
                  <th className="px-4 py-2.5 font-semibold">Default Objective</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(settings?.channelDefaults || []).map((ch) => (
                  <tr key={ch.key}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{ch.name}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={ch.isPaid ? 'info' : 'success'}>
                        {ch.isPaid ? 'Paid' : 'Organic'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {ch.isPaid
                        ? formatCurrency(ch.defaultCpr)
                        : `${ch.estimatedBaseRegistrations} est. base regs ($0)`}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{ch.objective}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
