"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";

import api from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClickableText } from "@/components/ui/clickable-text";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useBranding } from "@/context/BrandingContext";
import { useConfirm } from "@/context/ConfirmDialogContext";
import { useShippingAreasQuery } from "@/hooks/useShippingAreasQuery";
import { numberTextClass } from "@/lib/number-font";
import { shippingAreasQueryKey, shippingZonesQueryKey } from "@/lib/query-keys";
import { optionForm, optionPayload, optionPrice, type OptionForm } from "@/lib/shipping/area-options";
import { cn } from "@/lib/utils";
import { notify, normalizeError } from "@/notifications";
import type { ShippingArea, ShippingAreaBand, ShippingAreaOption } from "@/types";

/**
 * The Shipping page as delivery areas (owner, 2026-12-03: "make the shipping page more easy"): each area -- its name,
 * delivery time, default, on/off -- with its delivery options and their prices right in it, as shoppers meet them at
 * checkout. An option is one price (free from an order total if wanted) or, priced any other way, bands
 * (lib/shipping/area-options.ts; api 1.228.0 admin/shipping-areas/). An area's own fields go through shipping-zones.
 */
export default function ShippingPanel() {
  const tPages = useTranslations("pages");
  const queryClient = useQueryClient();
  const { data: areas = [], isLoading, isError, error } = useShippingAreasQuery();
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!isError) return;
    notify.error(error, {
      title: tPages("toastTitleShippingSettingsNotSaved"),
      fallbackMessage: tPages("toastDescShippingSettingsNotSaved"),
    });
  }, [isError, error, tPages]);

  /** After a change: the areas as the API answered them, or asked again; the order editors' areas too. */
  function changed(next?: ShippingArea[]) {
    if (next) queryClient.setQueryData(shippingAreasQueryKey, next);
    else void queryClient.invalidateQueries({ queryKey: shippingAreasQueryKey });
    void queryClient.invalidateQueries({ queryKey: shippingZonesQueryKey });
  }

  if (isLoading) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-medium text-foreground">{tPages("shippingAreasTitle")}</h3>
          <p className="text-sm text-muted-foreground">{tPages("shippingAreasHint")}</p>
        </div>
        {!adding ? (
          <Button type="button" size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" />
            {tPages("shippingAddArea")}
          </Button>
        ) : null}
      </div>

      {adding ? (
        <AreaForm
          onSaved={() => {
            setAdding(false);
            changed();
          }}
          onCancel={() => setAdding(false)}
        />
      ) : null}

      {areas.length === 0 && !adding ? (
        <p className="rounded-card border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {tPages("shippingAreasEmpty")}
        </p>
      ) : null}

      {/* The areas shoppers can pick first; one switched off moves to the bottom (owner, 2026-12-03). */}
      {[...areas]
        .sort((a, b) => Number(b.is_active) - Number(a.is_active))
        .map((area) => (
          <AreaCard key={area.public_id} area={area} onChanged={changed} />
        ))}
    </div>
  );
}

function useNotSaved() {
  const tPages = useTranslations("pages");
  return (e: unknown) =>
    notify.error(e, {
      title: tPages("toastTitleShippingSettingsNotSaved"),
      fallbackMessage: tPages("toastDescShippingSettingsNotSaved"),
    });
}

function useMoney() {
  const { currencySymbol } = useBranding();
  return (value: string | null) => `${currencySymbol}${Number(value || 0).toLocaleString()}`;
}

/** An area's name and delivery time, new or changed. */
function AreaForm({ area, onSaved, onCancel }: { area?: ShippingArea; onSaved: () => void; onCancel: () => void }) {
  const tPages = useTranslations("pages");
  const tCommon = useTranslations("common");
  const notSaved = useNotSaved();
  const [name, setName] = useState(area?.name ?? "");
  const [days, setDays] = useState(area?.delivery_time ?? "");
  const [saving, setSaving] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      notify.warning(tPages("shippingProblemAreaName"), { title: tPages("toastTitleShippingSettingsNotSaved") });
      return;
    }
    setSaving(true);
    const body = { name: name.trim(), estimated_delivery_text: days.trim() };
    try {
      if (area) await api.patch(`admin/shipping-zones/${area.public_id}/`, body);
      else await api.post("admin/shipping-zones/", body);
      onSaved();
    } catch (err) {
      notSaved(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 rounded-card border border-border bg-card p-4 sm:grid-cols-[1fr_12rem_auto]">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">{tPages("shippingAreaName")}</span>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tPages("shippingAreaNamePlaceholder")} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">{tPages("shippingAreaDeliveryTime")}</span>
        <Input
          value={days}
          onChange={(e) => setDays(e.target.value)}
          placeholder={tPages("shippingAreaDeliveryTimePlaceholder")}
        />
      </label>
      <div className="flex items-end gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? tCommon("saving") : tCommon("save")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {tCommon("cancel")}
        </Button>
      </div>
    </form>
  );
}

function AreaCard({ area, onChanged }: { area: ShippingArea; onChanged: (next?: ShippingArea[]) => void }) {
  const tPages = useTranslations("pages");
  const tCommon = useTranslations("common");
  const confirm = useConfirm();
  const notSaved = useNotSaved();
  const numClass = numberTextClass(useLocale());
  const [editing, setEditing] = useState(false);
  /** The option being changed ("new" for one being added), its form open under the list. */
  const [optionOpen, setOptionOpen] = useState<string | null>(null);

  async function patchArea(body: Record<string, unknown>) {
    try {
      await api.patch(`admin/shipping-zones/${area.public_id}/`, body);
      onChanged();
    } catch (e) {
      notSaved(e);
    }
  }

  async function deleteArea() {
    const ok = await confirm({
      title: tPages("shippingDeleteAreaTitle", { area: area.name }),
      message: tPages("shippingDeleteAreaMessage"),
      confirmText: tCommon("delete"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`admin/shipping-zones/${area.public_id}/`);
      onChanged();
    } catch (e) {
      // An area orders were delivered to is kept, and the API says how many (409 `zone_in_use`).
      const refused = normalizeError(e);
      const orders = Number((refused.raw as { orders?: unknown } | undefined)?.orders);
      if (refused.code === "zone_in_use" && Number.isFinite(orders)) {
        notify.error(tPages("shippingZoneInUse", { count: orders }), { title: tPages("shippingZoneInUseTitle") });
        return;
      }
      notSaved(e);
    }
  }

  async function writeOption(request: () => Promise<{ data: ShippingArea[] }>) {
    try {
      const { data } = await request();
      setOptionOpen(null);
      onChanged(data);
    } catch (e) {
      notSaved(e);
    }
  }

  async function removeOption(option: ShippingAreaOption) {
    const ok = await confirm({
      title: tPages("shippingRemoveOptionTitle", { name: option.name, area: area.name }),
      message: tPages("shippingRemoveOptionMessage"),
      confirmText: tPages("shippingRemove"),
      variant: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`admin/shipping-areas/${area.public_id}/options/${option.method_public_id}/`);
      onChanged();
    } catch (e) {
      notSaved(e);
    }
  }

  const optionsUrl = `admin/shipping-areas/${area.public_id}/options/`;

  return (
    <section className={cn("rounded-card border border-border bg-card", !area.is_active && "opacity-70")}>
      {editing ? (
        <div className="p-3">
          <AreaForm
            area={area}
            onSaved={() => {
              setEditing(false);
              onChanged();
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h4 className="font-medium text-foreground">{area.name}</h4>
            {area.delivery_time ? (
              <span className={cn("text-sm text-muted-foreground", numClass)}>
                · {tPages("shippingAreaDays", { days: area.delivery_time })}
              </span>
            ) : null}
            {area.is_default ? (
              <Badge variant="secondary" title={tPages("shippingZoneDefaultHint")}>
                {tPages("shippingZoneDefaultBadge")}
              </Badge>
            ) : null}
            {!area.is_active ? <Badge variant="outline">{tPages("shippingAreaOff")}</Badge> : null}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {!area.is_default && area.is_active ? (
              <ClickableText onClick={() => void patchArea({ is_default: true })}>
                {tPages("shippingZoneMakeDefault")}
              </ClickableText>
            ) : null}
            <ClickableText onClick={() => void patchArea({ is_active: !area.is_active })}>
              {area.is_active ? tPages("shippingAreaSwitchOff") : tPages("shippingAreaSwitchOn")}
            </ClickableText>
            <ClickableText onClick={() => setEditing(true)}>{tCommon("edit")}</ClickableText>
            <ClickableText onClick={() => void deleteArea()} className="text-destructive">
              {tCommon("delete")}
            </ClickableText>
          </div>
        </header>
      )}

      <div className="px-4 py-3">
        {area.options.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tPages("shippingAreaNoOptions")}</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {area.options.map((option) =>
              optionOpen === option.method_public_id ? (
                <li key={option.method_public_id} className="py-2">
                  <OptionEditor
                    option={option}
                    onSave={(body) => writeOption(() => api.patch(`${optionsUrl}${option.method_public_id}/`, body))}
                    onCancel={() => setOptionOpen(null)}
                  />
                </li>
              ) : (
                <li key={option.method_public_id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className={cn("text-sm font-medium", option.is_active ? "text-foreground" : "text-muted-foreground")}>
                      {option.name}
                    </p>
                    <p className={cn("text-sm text-muted-foreground", numClass)}>
                      <OptionPriceText option={option} />
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Switch
                      checked={option.is_active}
                      aria-label={tPages("shippingOptionOffer", { name: option.name, area: area.name })}
                      onCheckedChange={(on) =>
                        void writeOption(() =>
                          api.patch(`${optionsUrl}${option.method_public_id}/`, { is_active: on }),
                        )
                      }
                    />
                    <ClickableText onClick={() => setOptionOpen(option.method_public_id)}>{tCommon("edit")}</ClickableText>
                    <ClickableText onClick={() => void removeOption(option)} className="text-destructive">
                      {tPages("shippingRemove")}
                    </ClickableText>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}

        {optionOpen === "new" ? (
          <div className="mt-2">
            <OptionEditor onSave={(body) => writeOption(() => api.post(optionsUrl, body))} onCancel={() => setOptionOpen(null)} />
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setOptionOpen("new")}>
            <Plus className="size-4" />
            {tPages("shippingAddOption")}
          </Button>
        )}
      </div>
    </section>
  );
}

/** "৳60", "৳120 · free from ৳2,000", or the bands: "৳100 up to ৳500 · ৳50 from ৳500". */
function OptionPriceText({ option }: { option: ShippingAreaOption }) {
  const tPages = useTranslations("pages");
  const money = useMoney();
  const price = optionPrice(option);
  if (price.kind === "price") {
    return (
      <>
        {money(price.price)}
        {price.freeFrom ? ` · ${tPages("shippingOptionFreeFromText", { amount: money(price.freeFrom) })}` : null}
      </>
    );
  }
  const band = (one: ShippingAreaBand) =>
    one.min && one.max
      ? tPages("shippingBandTextBetween", { price: money(one.price), min: money(one.min), max: money(one.max) })
      : one.max
        ? tPages("shippingBandTextUpTo", { price: money(one.price), max: money(one.max) })
        : one.min
          ? tPages("shippingBandTextFrom", { price: money(one.price), min: money(one.min) })
          : money(one.price);
  return <>{price.bands.map(band).join(" · ")}</>;
}

const PROBLEM_KEYS = {
  name: "shippingProblemName",
  price: "shippingProblemPrice",
  freeFrom: "shippingProblemFreeFrom",
  band: "shippingProblemBand",
} as const;

/** An option's name and price: one price (free from an amount, if wanted), or bands. */
function OptionEditor({
  option,
  onSave,
  onCancel,
}: {
  option?: ShippingAreaOption;
  onSave: (body: object) => Promise<void>;
  onCancel: () => void;
}) {
  const tPages = useTranslations("pages");
  const tCommon = useTranslations("common");
  const [form, setForm] = useState<OptionForm>(() => optionForm(option));
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<OptionForm>) => setForm((prev) => ({ ...prev, ...patch }));
  const setBand = (index: number, patch: Partial<OptionForm["bands"][number]>) =>
    set({ bands: form.bands.map((band, at) => (at === index ? { ...band, ...patch } : band)) });

  async function save(e: FormEvent) {
    e.preventDefault();
    const result = optionPayload(form);
    if ("problem" in result) {
      notify.warning(tPages(PROBLEM_KEYS[result.problem]), { title: tPages("toastTitleShippingSettingsNotSaved") });
      return;
    }
    setSaving(true);
    try {
      await onSave(result.body);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-card border border-border bg-muted/30 p-3">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">{tPages("shippingOptionName")}</span>
        <Input
          value={form.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder={tPages("shippingOptionNamePlaceholder")}
        />
        {option ? <span className="mt-1 block text-xs text-muted-foreground">{tPages("shippingOptionRenameHint")}</span> : null}
      </label>

      {form.mode === "price" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">{tPages("shippingOptionPrice")}</span>
            <Input type="number" min={0} step="0.01" value={form.price} onChange={(e) => set({ price: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">{tPages("shippingOptionFreeFrom")}</span>
            <Input type="number" min={0} step="0.01" value={form.freeFrom} onChange={(e) => set({ freeFrom: e.target.value })} />
          </label>
        </div>
      ) : (
        <div className="space-y-2">
          {form.bands.map((band, index) => (
            <div key={index} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
              <label className="block">
                <span className="mb-1 block text-xs text-muted-foreground">{tPages("shippingBandFrom")}</span>
                <Input type="number" min={0} step="0.01" value={band.min} onChange={(e) => setBand(index, { min: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-muted-foreground">{tPages("shippingBandUpTo")}</span>
                <Input type="number" min={0} step="0.01" value={band.max} onChange={(e) => setBand(index, { max: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-muted-foreground">{tPages("shippingOptionPrice")}</span>
                <Input type="number" min={0} step="0.01" value={band.price} onChange={(e) => setBand(index, { price: e.target.value })} />
              </label>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={tPages("shippingRemoveBand")}
                disabled={form.bands.length === 1}
                onClick={() => set({ bands: form.bands.filter((_, at) => at !== index) })}
              >
                <X />
              </Button>
            </div>
          ))}
          <ClickableText onClick={() => set({ bands: [...form.bands, { min: "", max: "", price: "" }] })} className="text-sm">
            {tPages("shippingAddBand")}
          </ClickableText>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ClickableText
          className="text-sm"
          onClick={() => set(form.mode === "price" ? { mode: "bands" } : { mode: "price" })}
        >
          {form.mode === "price" ? tPages("shippingOptionUseBands") : tPages("shippingOptionUsePrice")}
        </ClickableText>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? tCommon("saving") : tCommon("save")}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            {tCommon("cancel")}
          </Button>
        </div>
      </div>
    </form>
  );
}
