import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { AppButton } from '../common/AppButton';
import { AppTextField } from '../common/AppTextField';
import { BottomSheet } from '../common/BottomSheet';
import { Chip } from '../common/Chip';
import { ServiceExtrasEditor } from '../common/ServiceExtrasEditor';
import { ServicePhotoField, type ServicePhotoDraft } from '../artist-onboarding/ServicePhotoField';
import { useTheme } from '../../core/theme/theme-provider';
import { errorMessage } from '../../core/api/error-message';
import { EMPTY_EXTRAS, draftFromService, extrasDraftSchema } from '../../utils/common/service-extras';
import { pricingDraftSchema } from '../../utils/artist-services/service-pricing';
import type { ServiceItem } from '../../types/artist-onboarding/artist-onboarding';
import type { CustomServiceInput } from '../../types/artist-services/artist-services';
import type { CatalogCategory } from '../../types/catalog/catalog';
import { PricingChooser, pricingDraftFrom, pricingPayload, type UnitPricingDraft } from '../catalog/PricingChooser';

const MAX_NAME = 120; // backend CustomServiceIn
const MAX_DESCRIPTION = 1000;
const MAX_SUGGESTION = 100; // backend SuggestedSubcategoryIn.name
/** The subcategory picker's "Suggest a new one" choice. */
const SUGGEST = -1;

interface CustomServiceSheetProps {
  /** The catalog tree (any active subcategory may hold a custom service). */
  categories: CatalogCategory[];
  /** Editing this service; absent when adding. Mount with a `key` per service so the fields start from it. */
  service?: ServiceItem;
  onClose: () => void;
  onSubmit: (input: CustomServiceInput) => Promise<void>;
}

function categoryOf(categories: CatalogCategory[], subId: number | undefined): number | null {
  return categories.find((c) => c.subcategories.some((s) => s.id === subId))?.id ?? null;
}

/**
 * Spec §2.2 "Add a custom service": a subcategory picker from /categories, then name, price, duration and an optional
 * description. Editing reuses it; any edit sends the service back to review, and the sheet says so.
 */
export function CustomServiceSheet({ categories, service, onClose, onSubmit }: CustomServiceSheetProps) {
  const theme = useTheme();
  // Adding can suggest a subcategory under any category; editing moves a service to an existing one only.
  const withSubs = service ? categories.filter((c) => c.subcategories.length) : categories;
  const [categoryId, setCategoryId] = useState<number | null>(categoryOf(withSubs, service?.subcategory_id));
  const [subId, setSubId] = useState<number | null>(service && categoryOf(withSubs, service.subcategory_id) !== null ? service.subcategory_id : null);
  const [name, setName] = useState(service?.name ?? '');
  const [price, setPrice] = useState(service ? String(Math.round(service.price_paise / 100)) : '');
  const [minutes, setMinutes] = useState(service ? String(service.duration_minutes) : '');
  const [description, setDescription] = useState(service?.description ?? '');
  const [suggestion, setSuggestion] = useState('');
  const [extras, setExtras] = useState(service ? draftFromService(service) : EMPTY_EXTRAS);
  const [photo, setPhoto] = useState<ServicePhotoDraft>({ url: service?.photo_url ?? null });
  const [pricing, setPricing] = useState<UnitPricingDraft>(() => (service
    ? pricingDraftFrom(service.pricing_unit, service.quantity_unit, service.min_quantity, null, service.duration_per_unit)
    : pricingDraftFrom('package', null, 1, null)));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const category = withSubs.find((c) => c.id === categoryId) ?? null;

  // A new service counts in the subcategory's unit until the artist picks another.
  const pickSub = (id: number) => {
    setSubId(id);
    const unit = category?.subcategories.find((s) => s.id === id)?.default_unit ?? null;
    if (!service && unit) setPricing((p) => (p.pricingUnit === 'package' ? pricingDraftFrom('package', null, 1, unit) : p));
  };

  const pickCategory = (id: number) => {
    const next = withSubs.find((c) => c.id === id);
    setCategoryId(id);
    setSubId(next?.subcategories.length === 1 ? next.subcategories[0].id : !service && next?.subcategories.length === 0 ? SUGGEST : null);
  };

  /** The input, or a message for the first problem. */
  const validate = (): CustomServiceInput | string => {
    if (subId === null || categoryId === null) return 'Pick a category and a subcategory.';
    if (subId === SUGGEST && !suggestion.trim()) return 'Name the subcategory you’d like us to add.';
    if (!name.trim()) return 'Enter a name for the service.';
    const priced = pricingDraftSchema.safeParse({ price, minutes });
    if (!priced.success) return priced.error.issues[0].message;
    const extra = extrasDraftSchema.safeParse(extras);
    if (!extra.success) return extra.error.issues[0].message;
    const unitPricing = pricingPayload(pricing);
    if (!unitPricing.value) return unitPricing.error ?? 'Check the pricing.';
    const place = subId === SUGGEST ? { suggested_subcategory: { parent_id: categoryId, name: suggestion.trim() } } : { subcategory_id: subId };
    const photoChange = photo.key === undefined ? {} : { photo_key: photo.key };
    return { ...place, name: name.trim(), ...priced.data, ...unitPricing.value, description: description.trim() || null, ...extra.data, ...photoChange };
  };

  const save = async () => {
    const input = validate();
    if (typeof input === 'string') { setError(input); return; }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(input);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible
      title={service ? 'Edit service' : 'Add a custom service'}
      onClose={onClose}
      footer={<AppButton label="Send for review" onPress={() => { void save(); }} loading={saving} />}
    >
      <AppText variant="caption" style={{ color: theme.colors.textSecondary, lineHeight: 19 }}>
        {service ? 'Saving sends it back for review.' : 'We check every custom service before it goes live.'}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {withSubs.map((c) => <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => pickCategory(c.id)} />)}
      </View>
      {category ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {category.subcategories.map((s) => <Chip key={s.id} label={s.name} selected={subId === s.id} onPress={() => pickSub(s.id)} />)}
          {!service ? <Chip label="+ Suggest a new one" selected={subId === SUGGEST} onPress={() => setSubId(SUGGEST)} /> : null}
        </View>
      ) : null}
      {subId === SUGGEST ? (
        <View style={{ gap: 6 }}>
          <AppTextField label="New subcategory" value={suggestion} onChangeText={setSuggestion} maxLength={MAX_SUGGESTION} placeholder="e.g. Couple portrait" />
          <AppText variant="caption" style={{ color: theme.colors.textSecondary, lineHeight: 19 }}>
            Only you see it until we add it to the catalog. Your service waits for that check.
          </AppText>
        </View>
      ) : null}
      <AppTextField label="Service name" value={name} onChangeText={setName} maxLength={MAX_NAME} placeholder="e.g. Glitter Arabic" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <AppTextField label={pricing.pricingUnit === 'per_unit' ? `Price per ${pricing.unit} (₹)` : 'Price (₹)'} value={price} onChangeText={setPrice} keyboardType="number-pad" placeholder="2500" />
        </View>
        <View style={{ flex: 1 }}>
          <AppTextField label="Duration (minutes)" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" placeholder="60" />
        </View>
      </View>
      <PricingChooser value={pricing} onChange={setPricing} />
      <AppTextField label="Description (optional)" value={description} onChangeText={setDescription} maxLength={MAX_DESCRIPTION} placeholder="About this service" />
      <ServicePhotoField value={photo} onChange={setPhoto} />
      <ServiceExtrasEditor value={extras} onChange={setExtras} />
      {error ?<AppText variant="caption" style={{ color: theme.colors.error }}>{error}</AppText> : null}
    </BottomSheet>
  );
}
