import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import DashboardLayout from "../../components/layout/DashboardLayout";
import CRMSectionCard from "../../components/crm/CRMSectionCard";
import { copyToClipboard } from "../../lib/clipboard";
import { isValidPhoneNumber, PHONE_NUMBER_MAX_LENGTH, sanitizePhoneNumber } from "../../lib/shared/phoneNumber";
import { getCompanyDetails, getServicesSetupStatus, listAppointments, listDomainMappings, listJobSheets, listServices, listTeamMembers, updateCompanyDetails } from "../api";
import type { CompanyDetails, DomainMapping, ServiceSettings, TeamMember } from "../types";

const inputClass = "h-[38px] w-full rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-blue-500";
const textareaClass = "min-h-[96px] w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500";
type CompanyDetailsField = "companyName" | "contactPerson" | "phone";
type CompanyDetailsErrors = Partial<Record<CompanyDetailsField, string>>;

export default function CompanyDetailsPage() {
  const [form, setForm] = useState<CompanyDetails>({ id: "", companyName: "", companyEmail: "", contactPerson: "", phone: "", address: "" });
  const [settings, setSettings] = useState<ServiceSettings | null>(null);
  const [domains, setDomains] = useState<DomainMapping[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CompanyDetailsErrors>({});
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [usageSummary, setUsageSummary] = useState({ services: 0, appointments: 0, jobSheets: 0 });

  useEffect(() => {
    const load = async () => {
      try {
        const [companyDetails, setupStatus, domainMappings, members, services, appointments, jobSheets] = await Promise.all([
          getCompanyDetails(),
          getServicesSetupStatus(),
          listDomainMappings(),
          listTeamMembers(),
          listServices(),
          listAppointments(),
          listJobSheets(),
        ]);
        setForm(companyDetails);
        setSettings(setupStatus);
        setDomains(domainMappings);
        setTeamMembers(members);
        setUsageSummary({
          services: services.length,
          appointments: appointments.length,
          jobSheets: jobSheets.length,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load company details.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleSave = async () => {
    const validationErrors: CompanyDetailsErrors = {};
    if (!form.companyName.trim()) {
      validationErrors.companyName = "Company Name is required.";
    }
    if (!form.contactPerson.trim()) {
      validationErrors.contactPerson = "Contact Person Name is required.";
    }
    if (!isValidPhoneNumber(form.phone)) {
      validationErrors.phone = "Phone number must contain digits only and be no more than 20 digits.";
    }
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    try {
      setSaving(true);
      setError(null);
      setSavedMessage(null);
      setForm(await updateCompanyDetails(form));
      setSavedMessage("Company details updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update company details.");
    } finally {
      setSaving(false);
    }
  };

  const verifiedDomain = domains.find((item) => item.verificationStatus === "verified");
  const pendingDomain = domains.find((item) => item.verificationStatus === "pending");
  const accessUrl = form.publicBookingBaseUrl || (verifiedDomain?.domain ? `https://${verifiedDomain.domain}` : window.location.origin);

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Company Details</h1>
            <p className="text-sm text-slate-500">Manage core company information used across Services settings.</p>
          </div>
          <button type="button" disabled={saving || loading} onClick={() => void handleSave()} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white">{saving ? "Saving..." : "Save"}</button>
        </div>
        {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">{error}</div> : null}
        {savedMessage ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{savedMessage}</div> : null}
        <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
          <CRMSectionCard title="Basic Information">
            <div className="grid gap-4 md:grid-cols-2">
              <div><label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="company-name">Company Name <span className="text-rose-500" aria-hidden="true">*</span></label><input id="company-name" required className={`${inputClass}${fieldErrors.companyName ? " border-rose-500" : ""}`} value={form.companyName} aria-invalid={Boolean(fieldErrors.companyName)} aria-describedby={fieldErrors.companyName ? "company-name-error" : undefined} onChange={(e) => { setForm({ ...form, companyName: e.target.value }); setFieldErrors({ ...fieldErrors, companyName: undefined }); }} />{fieldErrors.companyName ? <p id="company-name-error" className="mt-1 text-xs text-rose-600">{fieldErrors.companyName}</p> : null}</div>
              <div><label className="mb-1.5 block text-sm font-medium text-slate-700">Company Email</label><input className={inputClass} value={form.companyEmail} onChange={(e) => setForm({ ...form, companyEmail: e.target.value })} /></div>
              <div><label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="contact-person">Contact Person Name <span className="text-rose-500" aria-hidden="true">*</span></label><input id="contact-person" required className={`${inputClass}${fieldErrors.contactPerson ? " border-rose-500" : ""}`} value={form.contactPerson} aria-invalid={Boolean(fieldErrors.contactPerson)} aria-describedby={fieldErrors.contactPerson ? "contact-person-error" : undefined} onChange={(e) => { setForm({ ...form, contactPerson: e.target.value }); setFieldErrors({ ...fieldErrors, contactPerson: undefined }); }} />{fieldErrors.contactPerson ? <p id="contact-person-error" className="mt-1 text-xs text-rose-600">{fieldErrors.contactPerson}</p> : null}</div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="company-phone">Phone</label>
                <input
                  id="company-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={PHONE_NUMBER_MAX_LENGTH}
                  placeholder="Enter phone number"
                  className={`${inputClass}${fieldErrors.phone ? " border-rose-500" : ""}`}
                  value={form.phone}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={fieldErrors.phone ? "company-phone-error" : undefined}
                  onChange={(e) => {
                    const numericValue = sanitizePhoneNumber(e.target.value);
                    setForm({ ...form, phone: numericValue });
                    setFieldErrors({ ...fieldErrors, phone: undefined });
                  }}
                />
                {fieldErrors.phone ? <p id="company-phone-error" className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p> : null}
              </div>
              <div className="md:col-span-2"><label className="mb-1.5 block text-sm font-medium text-slate-700">Address</label><textarea className={textareaClass} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            </div>
          </CRMSectionCard>
          <CRMSectionCard title="Access and Locale">
            <div className="space-y-4 text-sm text-slate-600">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Access URL</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className="break-all text-slate-800">{accessUrl}</p>
                  <button
                    type="button"
                    onClick={() => {
                      void copyToClipboard(accessUrl).then((success) => {
                        if (success) {
                          setCopiedUrl(true);
                          setTimeout(() => setCopiedUrl(false), 2000);
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    title="Copy Access URL"
                  >
                    {copiedUrl ? (
                      <>
                        <Check size={12} className="text-emerald-600" />
                        <span className="text-emerald-600">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <div><p className="text-xs uppercase tracking-wide text-slate-500">Mapped Domain Status</p><p className="mt-1 break-all text-slate-800">{verifiedDomain ? `Verified: ${verifiedDomain.domain}` : pendingDomain ? `Pending: ${pendingDomain.domain}` : "No mapped domain yet"}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-slate-500">Timezone</p><p className="mt-1 text-slate-800">{settings?.defaultTimezone || "Not configured"}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-slate-500">Service Contact</p><p className="mt-1 break-all text-slate-800">{form.serviceContactName || form.contactPerson || "-"} {form.serviceContactEmail ? `(${form.serviceContactEmail})` : ""}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-slate-500">Services Enabled</p><p className="mt-1 text-slate-800">{settings?.isServicesEnabled ? "Enabled" : "Not enabled"}</p></div>
              <div><p className="text-xs uppercase tracking-wide text-slate-500">Service Team</p><p className="mt-1 text-slate-800">{teamMembers.length} active team member{teamMembers.length === 1 ? "" : "s"}</p></div>
            </div>
          </CRMSectionCard>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Catalog Services</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">{usageSummary.services}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Appointments</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">{usageSummary.appointments}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Job Sheets</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">{usageSummary.jobSheets}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Mapped Domains</div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">{domains.length}</div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
