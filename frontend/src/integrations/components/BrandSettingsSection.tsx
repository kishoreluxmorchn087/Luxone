import CRMSectionCard from "../../components/crm/CRMSectionCard";
import type { SocialBrand } from "../types";
import SocialAccountsConnectCard from "./SocialAccountsConnectCard";

type Props = {
  brands: SocialBrand[];
  onCreateBrand: () => void;
  onEditBrand: (brand: SocialBrand) => void;
  onDeleteBrand: (brand: SocialBrand) => void;
  deletingBrandId?: number | null;
  onRemoveAccount: (account: NonNullable<SocialBrand["accounts"]>[number]) => void;
  removingAccountId?: number | null;
  onConnectAccount: (brand: SocialBrand, platform: "facebook" | "x") => void;
  onDisconnectAccount: (accountId: number) => void;
  onSyncAccount?: (accountId: number) => void;
  onFacebookOAuthConnect?: (accountId: number) => void;
};

export default function BrandSettingsSection({
  brands,
  onCreateBrand,
  onEditBrand,
  onDeleteBrand,
  deletingBrandId = null,
  onRemoveAccount,
  removingAccountId = null,
  onConnectAccount,
  onDisconnectAccount,
  onSyncAccount,
  onFacebookOAuthConnect,
}: Props) {
  return (
    <div className="space-y-4">
      <CRMSectionCard title="Brand Settings" action={<button type="button" onClick={onCreateBrand} className="rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white">Create Brand</button>}>
        {!brands.length ? (
          <p className="text-sm text-slate-500">Create a social brand to start connecting X and Facebook accounts.</p>
        ) : (
          <div className="space-y-4">
            {brands.map((brand) => (
              <div key={brand.id} className="space-y-3 rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-semibold text-slate-900">{brand.brand_name}</div>
                    <p className="mt-1 text-sm text-slate-500">{brand.brand_description || "No brand description provided."}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => onEditBrand(brand)} className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-700">Edit Brand</button>
                    <button
                      type="button"
                      onClick={() => onDeleteBrand(brand)}
                      disabled={deletingBrandId === brand.id}
                      className="rounded-md border border-rose-200 px-3 py-2 text-xs text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingBrandId === brand.id ? "Deleting..." : "Delete Brand"}
                    </button>
                  </div>
                </div>
                <SocialAccountsConnectCard
                  accounts={brand.accounts || []}
                  onRemove={onRemoveAccount}
                  removingAccountId={removingAccountId}
                  onConnect={(platform) => onConnectAccount(brand, platform)}
                  onDisconnect={(account) => onDisconnectAccount(account.id)}
                  onSync={(account) => onSyncAccount?.(account.id)}
                  onFacebookOAuthConnect={(account) => onFacebookOAuthConnect?.(account.id)}
                />
              </div>
            ))}
          </div>
        )}
      </CRMSectionCard>
    </div>
  );
}
