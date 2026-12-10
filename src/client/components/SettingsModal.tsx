import React from 'react';
import { Bell, EyeOff, RotateCcw, Settings, Sparkles } from 'lucide-react';
import type {
  AnimationLevel,
  AutoPauseMode,
  EventFrequency,
  NotificationCategory,
  UserSettings,
} from '../config/animationConfig.ts';
import { ActionButton, PanelShell, SurfaceCard } from './ui/index.ts';

interface SettingsModalProps {
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onClose: () => void;
}

const CATEGORY_META: { id: NotificationCategory; label: string; accent: string }[] = [
  { id: 'economy', label: 'Ekonomi', accent: '#F0A94A' },
  { id: 'politics', label: 'Siyaset', accent: '#D4AF4F' },
  { id: 'military', label: 'Askerî', accent: '#E5645B' },
  { id: 'diplomacy', label: 'Diplomasi', accent: '#5BA8F0' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  const setFreq = (eventFrequency: EventFrequency) => onChange({ ...settings, eventFrequency });
  const setAutoPause = (autoPauseMode: AutoPauseMode) => onChange({ ...settings, autoPauseMode });
  const setAnim = (animationLevel: AnimationLevel) => onChange({ ...settings, animationLevel });

  const toggleCategory = (cat: NotificationCategory) => {
    onChange({
      ...settings,
      categoriesEnabled: {
        ...settings.categoriesEnabled,
        [cat]: !settings.categoriesEnabled[cat],
      },
    });
  };

  return (
    <PanelShell
      title="Bildirim ve Görsel Ayarlar"
      subtitle="Olay akışı, otomatik duraklatma ve harita efekt tercihleri"
      icon={<Settings className="w-5 h-5" />}
      accentColor="#D4AF4F"
      helpText="Bildirim kategorilerini, otomatik duraklatma davranışını ve harita animasyon yoğunluğunu buradan özelleştirebilirsiniz."
      onClose={onClose}
      widthClass="max-w-2xl"
    >
      <div className="space-y-5 text-[13px]">
        {/* Bildirim Ayarları */}
        <section className="space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--gold-hi)]">
            <Bell className="w-4 h-4" />
            Bildirimler ve Olay Akışı
          </div>

          {/* Olay Sıklığı */}
          <SurfaceCard className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-1)]">Olay Sıklığı</span>
              <span className="text-xs text-[var(--text-3)]">Varsayılan: Az</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'low', label: 'Az (Önerilen)' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'high', label: 'Çok' },
                ] as { id: EventFrequency; label: string }[]
              ).map((opt) => (
                <ActionButton
                  key={opt.id}
                  size="sm"
                  variant={settings.eventFrequency === opt.id ? 'primary' : 'secondary'}
                  onClick={() => setFreq(opt.id)}
                  fullWidth
                >
                  {opt.label}
                </ActionButton>
              ))}
            </div>
          </SurfaceCard>

          {/* Otomatik Duraklatma */}
          <SurfaceCard className="space-y-2.5">
            <span className="font-semibold text-[var(--text-1)] block">Otomatik Duraklatma</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'critical', label: 'Sadece Kritik' },
                  { id: 'all', label: 'Tüm Olaylarda' },
                  { id: 'none', label: 'Hiç' },
                ] as { id: AutoPauseMode; label: string }[]
              ).map((opt) => (
                <ActionButton
                  key={opt.id}
                  size="sm"
                  variant={settings.autoPauseMode === opt.id ? 'primary' : 'secondary'}
                  onClick={() => setAutoPause(opt.id)}
                  fullWidth
                >
                  {opt.label}
                </ActionButton>
              ))}
            </div>
          </SurfaceCard>

          {/* Ekonomik Haberler + Kategori Filtreleri */}
          <SurfaceCard className="space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--text-1)]">Ekonomik Haberleri Göster</div>
                <div className="text-xs text-[var(--text-2)]">
                  Eşik uyarıları (%10+ enflasyon, bütçe özeti) bildirim olarak görünsün
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showEconomicNews}
                onChange={(e) =>
                  onChange({ ...settings, showEconomicNews: e.target.checked })
                }
                className="w-4 h-4 accent-[#D4AF4F] cursor-pointer"
              />
            </label>

            <div className="pt-3 border-t border-[var(--line)] space-y-2">
              <span className="text-xs font-semibold text-[var(--text-2)] block">
                Bildirim Kategorileri
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CATEGORY_META.map((cat) => {
                  const active = settings.categoriesEnabled[cat.id];
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      style={
                        active
                          ? {
                              color: cat.accent,
                              borderColor: `${cat.accent}77`,
                              backgroundColor: `${cat.accent}1A`,
                            }
                          : undefined
                      }
                      className={`py-2 px-3 rounded-[6px] border text-xs font-semibold transition-colors ui-btn-feedback cursor-pointer ${
                        active
                          ? ''
                          : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-3)] line-through'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {settings.suppressedEventKeys.length > 0 && (
              <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-2)] flex items-center gap-1.5">
                  <EyeOff className="w-4 h-4 text-[var(--text-3)]" />
                  {settings.suppressedEventKeys.length} küçük bildirim susturuldu
                </span>
                <ActionButton
                  size="sm"
                  variant="secondary"
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={() => onChange({ ...settings, suppressedEventKeys: [] })}
                >
                  Tümünü Sıfırla
                </ActionButton>
              </div>
            )}
          </SurfaceCard>
        </section>

        {/* Animasyon ve Harita Ayarları */}
        <section className="space-y-3 pt-2 border-t border-[var(--line)]">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--gold-hi)]">
            <Sparkles className="w-4 h-4" />
            Animasyonlar ve Harita Efektleri
          </div>

          <SurfaceCard className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'off', label: 'Kapalı' },
                  { id: 'light', label: 'Hafif' },
                  { id: 'full', label: 'Tam' },
                ] as { id: AnimationLevel; label: string }[]
              ).map((opt) => (
                <ActionButton
                  key={opt.id}
                  size="sm"
                  variant={settings.animationLevel === opt.id ? 'primary' : 'secondary'}
                  onClick={() => setAnim(opt.id)}
                  fullWidth
                >
                  {opt.label}
                </ActionButton>
              ))}
            </div>

            <label className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--line)] cursor-pointer">
              <div>
                <div className="font-semibold text-[var(--text-1)]">Bulut / Hafif Sis Katmanı</div>
                <div className="text-xs text-[var(--text-2)]">
                  Harita üzerinde yavaş kayan atmosferik katman (Tam modda aktif)
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.cloudsEnabled}
                disabled={settings.animationLevel !== 'full'}
                onChange={(e) => onChange({ ...settings, cloudsEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#D4AF4F] disabled:opacity-40 cursor-pointer"
              />
            </label>
          </SurfaceCard>
        </section>
      </div>
    </PanelShell>
  );
};
