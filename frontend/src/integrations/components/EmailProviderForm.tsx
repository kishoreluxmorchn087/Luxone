import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import CRMModalBase from "../../components/crm/CRMModalBase";
import { protocolOptions, providerOptions } from "../config";
import type {
  EmailProviderFormValues,
  EmailProviderIntegration,
  IntegrationProviderType,
} from "../types";
import { getProviderLabel, isValidEmail, isValidEmailForProvider } from "../utils";

type ProviderField =
  | "provider_type"
  | "protocol_type"
  | "email_address"
  | "display_name"
  | "reply_to_address"
  | "access_token";

type ProviderFieldErrors = Partial<Record<ProviderField, string>>;

type SubmitResult = {
  success: boolean;
  fieldErrors?: ProviderFieldErrors;
  formError?: string;
};

type Props = {
  open: boolean;
  initialValue?: EmailProviderIntegration | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: EmailProviderFormValues) => Promise<SubmitResult>;
};

type FormValues = Omit<EmailProviderFormValues, "provider_type" | "protocol_type"> & {
  provider_type: IntegrationProviderType | "";
  protocol_type: EmailProviderFormValues["protocol_type"] | "";
};

const emptyValues: FormValues = {
  provider_type: "",
  protocol_type: "",
  email_address: "",
  display_name: "",
  reply_to_address: "",
  is_active: false,
  is_default_from: false,
  sync_enabled: false,
  sales_inbox_enabled: false,
  instant_notification_enabled: false,
  crm_sync_enabled: false,
  access_token: "",
  refresh_token: "",
  token_expiry: "",
};

export default function EmailProviderForm({
  open,
  initialValue,
  submitting = false,
  onClose,
  onSubmit,
}: Props) {
  const [values, setValues] = useState<FormValues>(emptyValues);
  const [errors, setErrors] = useState<ProviderFieldErrors>({});
  const [formError, setFormError] = useState<string>("");
  const [isAccessTokenVisible, setIsAccessTokenVisible] = useState(false);
  const formId = useId();
  const fieldRefs = useRef<Partial<Record<ProviderField, HTMLElement | null>>>({});
  const requiresAccessToken = !initialValue || !initialValue.has_access_token;

  useEffect(() => {
    if (initialValue) {
      setValues({
        provider_type: initialValue.provider_type,
        protocol_type: initialValue.protocol_type,
        email_address: initialValue.email_address,
        display_name: initialValue.display_name || "",
        reply_to_address: initialValue.reply_to_address || "",
        is_active: initialValue.is_active,
        is_default_from: initialValue.is_default_from,
        sync_enabled: initialValue.sync_enabled,
        sales_inbox_enabled: initialValue.sales_inbox_enabled,
        instant_notification_enabled: initialValue.instant_notification_enabled,
        crm_sync_enabled: initialValue.crm_sync_enabled,
        access_token: "",
        refresh_token: "",
        token_expiry: initialValue.token_expiry || "",
      });
    } else {
      setValues(emptyValues);
    }
    setErrors({});
    setFormError("");
  }, [initialValue, open]);

  const setField = <K extends keyof FormValues>(
    key: K,
    value: FormValues[K]
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (key in errors || key === "provider_type") {
      setErrors((current) => ({
        ...current,
        [key]: undefined,
        ...(key === "provider_type" ? { email_address: undefined } : {}),
      }));
    }
    setFormError("");
  };

  const scrollToFirstError = (nextErrors: ProviderFieldErrors) => {
    const firstField = (Object.keys(nextErrors) as ProviderField[]).find(
      (field) => nextErrors[field]
    );
    if (!firstField) {
      return;
    }
    const element = fieldRefs.current[firstField];
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    element?.focus();
  };

  const validate = useMemo(
    () => () => {
      const nextErrors: ProviderFieldErrors = {};

      if (!values.provider_type) {
        nextErrors.provider_type = "Provider type is required";
      }
      if (!values.protocol_type) {
        nextErrors.protocol_type = "Protocol type is required";
      }

      if (!values.email_address.trim()) {
        nextErrors.email_address = "Email address is required";
      } else if (!isValidEmail(values.email_address)) {
        nextErrors.email_address = "Enter a valid email address";
      } else if (values.provider_type && !isValidEmailForProvider(values.email_address, values.provider_type)) {
        nextErrors.email_address = `Enter an email address that matches ${getProviderLabel(values.provider_type)}`;
      }

      if (!values.display_name.trim()) {
        nextErrors.display_name = "Display name is required";
      }

      if (requiresAccessToken && !values.access_token?.trim()) {
        nextErrors.access_token = "App Password / Access Token is required";
      }

      const replyTo = values.reply_to_address.trim();
      if (replyTo && !isValidEmail(replyTo)) {
        nextErrors.reply_to_address = "Enter a valid email address";
      } else if (replyTo && values.provider_type && !isValidEmailForProvider(replyTo, values.provider_type)) {
        nextErrors.reply_to_address = `Enter an email address that matches ${getProviderLabel(values.provider_type)}`;
      }

      return nextErrors;
    },
    [requiresAccessToken, values]
  );

  const applyFieldErrors = (nextErrors: ProviderFieldErrors, nextFormError = "") => {
    setErrors(nextErrors);
    setFormError(nextFormError);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => scrollToFirstError(nextErrors));
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      applyFieldErrors(nextErrors);
      return;
    }
    const providerType = values.provider_type;
    const protocolType = values.protocol_type;
    if (!providerType || !protocolType) return;

    const result = await onSubmit({
      ...values,
      provider_type: providerType,
      protocol_type: protocolType,
      email_address: values.email_address.trim(),
      display_name: values.display_name.trim(),
      reply_to_address: values.reply_to_address.trim(),
      access_token: initialValue && !values.access_token?.trim() ? undefined : values.access_token,
    });

    if (!result.success) {
      applyFieldErrors(result.fieldErrors || {}, result.formError || "");
    }
  };

  const inputClassName = (field: ProviderField) =>
    `w-full rounded-md px-3 py-2 outline-none transition ${
      errors[field]
        ? "border border-rose-400 bg-rose-50 text-rose-900 focus:border-rose-500"
        : "border border-slate-300 focus:border-blue-500"
    }`;

  const renderFieldError = (field: ProviderField) =>
    errors[field] ? <p className="text-xs text-rose-600">{errors[field]}</p> : null;

  return (
    <CRMModalBase
      open={open}
      title={initialValue ? "Edit Email Provider" : "Add Email Provider"}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={submitting}
            className="inline-flex items-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Saving..." : "Save"}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
        {formError ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {formError}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="text-slate-600">Provider Type <span className="text-rose-500">*</span></span>
            <select
              required
              ref={(element) => {
                fieldRefs.current.provider_type = element;
              }}
              value={values.provider_type}
              onChange={(event) =>
                setField("provider_type", event.target.value as FormValues["provider_type"])
              }
              className={`${inputClassName("provider_type")} ${values.provider_type ? "text-slate-900" : "text-slate-400"}`}
            >
              <option value="" disabled>Select provider type</option>
              {providerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {renderFieldError("provider_type")}
          </label>

          <label className="space-y-1 text-sm">
            <span className="text-slate-600">Protocol Type <span className="text-rose-500">*</span></span>
            <select
              required
              ref={(element) => {
                fieldRefs.current.protocol_type = element;
              }}
              value={values.protocol_type}
              onChange={(event) =>
                setField(
                  "protocol_type",
                  event.target.value as FormValues["protocol_type"]
                )
              }
              className={`${inputClassName("protocol_type")} ${values.protocol_type ? "text-slate-900" : "text-slate-400"}`}
            >
              <option value="" disabled>Select protocol type</option>
              {protocolOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {renderFieldError("protocol_type")}
          </label>

          <label className="space-y-1 text-sm">
            <span className="text-slate-600">Email Address <span className="text-rose-500">*</span></span>
            <input
              type="email"
              id={`${formId}-provider-email-address`}
              name="provider_email_address"
              autoComplete="off"
              required
              ref={(element) => {
                fieldRefs.current.email_address = element;
              }}
              value={values.email_address}
              onChange={(event) => setField("email_address", event.target.value)}
              className={inputClassName("email_address")}
              placeholder="support@gmail.com"
            />
            {renderFieldError("email_address")}
          </label>

          <label className="space-y-1 text-sm">
            <span className="text-slate-600">Display Name <span className="text-rose-500">*</span></span>
            <input
              required
              ref={(element) => {
                fieldRefs.current.display_name = element;
              }}
              value={values.display_name}
              onChange={(event) => setField("display_name", event.target.value)}
              className={inputClassName("display_name")}
              placeholder="Support Team"
            />
            {renderFieldError("display_name")}
          </label>

          <label className="space-y-1 text-sm">
            <span className="text-slate-600">Reply-To Address</span>
            <input
              type="email"
              ref={(element) => {
                fieldRefs.current.reply_to_address = element;
              }}
              value={values.reply_to_address}
              onChange={(event) => setField("reply_to_address", event.target.value)}
              className={inputClassName("reply_to_address")}
              placeholder="support@gmail.com"
            />
            {renderFieldError("reply_to_address")}
          </label>

          {[ 
            ["is_active", "Active"],
            ["is_default_from", "Default From"],
            ["sync_enabled", "Enable Sync"],
            ["crm_sync_enabled", "Enable CRM Sync"],
            ["sales_inbox_enabled", "Enable SalesInbox"],
            ["instant_notification_enabled", "Enable Notifications"],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(values[key as keyof EmailProviderFormValues])}
                onChange={(event) =>
                  setField(
                    key as keyof FormValues,
                    event.target.checked as never
                  )
                }
              />
              {label}
            </label>
          ))}

          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-slate-600">
              App Password / Access Token{" "}
              {requiresAccessToken ? <span className="text-rose-500">*</span> : null}
            </span>
            <div className="relative">
              <input
                type={isAccessTokenVisible ? "text" : "password"}
                id={`${formId}-provider-access-token`}
                name="provider_access_token"
                autoComplete="new-password"
                required={requiresAccessToken}
                ref={(element) => {
                  fieldRefs.current.access_token = element;
                }}
                value={values.access_token || ""}
                onChange={(event) => setField("access_token", event.target.value)}
                className={`${inputClassName("access_token")} pr-10`}
                placeholder={initialValue?.has_access_token ? "Leave blank to keep saved credentials" : "Required for live inbox sync"}
              />
              <button
                type="button"
                aria-label={isAccessTokenVisible ? "Hide app password" : "Show app password"}
                aria-pressed={isAccessTokenVisible}
                onClick={() => setIsAccessTokenVisible((visible) => !visible)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {isAccessTokenVisible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {renderFieldError("access_token")}
          </label>

          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="text-slate-600">Refresh Token (Optional)</span>
            <input
              type="password"
              id={`${formId}-provider-refresh-token`}
              name="provider_refresh_token"
              autoComplete="new-password"
              value={values.refresh_token || ""}
              onChange={(event) => setField("refresh_token", event.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none transition focus:border-blue-500"
              placeholder="Optional"
            />
          </label>
        </div>
      </form>
    </CRMModalBase>
  );
}
