import React, { useState } from 'react';
import { ChevronRight, ChevronLeft, Compass, ExternalLink, HelpCircle, Keyboard } from 'lucide-react';
import type { ActivePanelId } from './SideMenus.tsx';
import { ActionButton, PanelShell, SurfaceCard } from './ui/index.ts';

interface TutorialOverlayProps {
  onClose: () => void;
  onOpenPanel?: (panel: ActivePanelId) => void;
  onFocusCapital?: () => void;
}

interface TutorialStep {
  title: string;
  body: string;
  actionLabel?: string;
  panelId?: ActivePanelId;
  focusCapital?: boolean;
}

const STEPS: TutorialStep[] = [
  {
    title: '1. Ülkeni ve Başkentini İncele',
    body: 'Haritada kendi ülkenin şehirlerinden birine tıkla. Açılan bölge penceresinden şehirdeki fabrikaları, insan gücünü, savunma seviyesini ve ikmal durumunu görebilirsin.',
    actionLabel: 'Başkente Odaklan',
    focusCapital: true,
  },
  {
    title: '2. Fabrika ve Konut İnşa Et',
    body: 'Ekonomini büyütmek için şehirlerine “Fabrika” inşa et. Asker yetiştirmek için insan gücüne ihtiyacın olacak; “Evler” inşa ederek insan gücü kapasiteni artırabilirsin.',
    actionLabel: 'Ekonomi Panelini Aç',
    panelId: 'economy',
  },
  {
    title: '3. Üretimi Düzenle',
    body: 'Sağ komuta çubuğundaki Üretim sekmesinden fabrikalarını Piyade Donanımı, Tank Parçaları, Topçu ve Tüketim Malları arasında paylaştır.',
    actionLabel: 'Üretim Panelini Aç',
    panelId: 'production',
  },
  {
    title: '4. Asker Yetiştir ve Çıkış Şehri Seç',
    body: 'Ordu menüsünden birlik eğit. Haritadan bir kendi şehrine tıklayıp “Ordu Oluşturma Şehri Seç” butonuna basarak yeni orduların çıkacağı şehri belirleyebilirsin.',
    actionLabel: 'Ordu Panelini Aç',
    panelId: 'army',
  },
  {
    title: '5. Aşamalı İşgal ve Cephe Savaşları',
    body: 'Orduna tıklayıp haritada kendi, müttefik veya düşman şehirlerine sol veya sağ tıkla yürüt. Düşman toprağına giren ordu cephe açar ve %100 kuşatma dolduğunda bölge fethedilir.',
    actionLabel: 'Muharebeleri Aç',
    panelId: 'battles',
  },
  {
    title: '6. Tarihsel Komutanlar ve İstihbarat',
    body: 'Komutanlar ordularına saldırı ve savunma bonusu verir. İstihbarat dairesiyle sınır ötesi düşman kuvvetlerini 45 gün boyunca haritada görünür kılabilirsin.',
    actionLabel: 'İstihbaratı Aç',
    panelId: 'intel',
  },
  {
    title: '7. Ülke Dönüşümleri ve Barış Masası',
    body: 'Hükümet panelindeki Ülke Dönüşümleri sekmesinden tarihî imparatorlukları ilan edebilir, Diplomasi ve Barış Masasından toprak, vasal, para ve insan gücü talep edebilirsin.',
    actionLabel: 'Hükümet Panelini Aç',
    panelId: 'government',
  },
  {
    title: '8. Araştırma ve P2P Çok Oyunculu',
    body: 'Teknoloji ağacından yeni silahlar, uçaklar, donanma ve nükleer programları aç. Ana menüden P2P oda kurarak arkadaşlarınla aynı haritada eş zamanlı oynayabilirsin.',
    actionLabel: 'Araştırmayı Aç',
    panelId: 'research',
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  onClose,
  onOpenPanel,
  onFocusCapital,
}) => {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  return (
    <PanelShell
      title={`Genelkurmay Rehberi · ${step + 1}/${STEPS.length}`}
      subtitle="Harekât masası temel komutları ve sefer yönetimi"
      icon={<HelpCircle className="w-5 h-5" />}
      accentColor="#D4AF4F"
      helpText="Tüm strateji panellerinin başlığındaki Rehber butonundan ilgili ekranın ayrıntılı açıklamasına ulaşabilirsiniz."
      onClose={onClose}
      widthClass="max-w-[620px]"
    >
      <div className="space-y-4">
        {/* Quick Step Switcher */}
        <div className="grid grid-cols-8 gap-1.5">
          {STEPS.map((s, i) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStep(i)}
              title={s.title}
              className={`py-1.5 rounded-[6px] border font-mono-num text-xs font-bold transition-colors cursor-pointer ${
                i === step
                  ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--gold-hi)]'
                  : i < step
                  ? 'bg-[#0F2019] border-[var(--ok)]/40 text-[var(--ok)]'
                  : 'bg-[var(--bg-1)] border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]'
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>

        <SurfaceCard className="space-y-3">
          <h3 className="font-display text-lg font-bold tracking-wide uppercase text-[var(--text-1)]">
            {current.title}
          </h3>
          <p className="text-sm text-[var(--text-2)] leading-relaxed">{current.body}</p>

          {current.actionLabel &&
            ((current.focusCapital && onFocusCapital) || (current.panelId && onOpenPanel)) && (
              <div className="pt-1">
                <ActionButton
                  size="sm"
                  variant="secondary"
                  accentColor="#D4AF4F"
                  icon={
                    current.focusCapital ? (
                      <Compass className="w-3.5 h-3.5" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )
                  }
                  onClick={() => {
                    if (current.focusCapital && onFocusCapital) onFocusCapital();
                    else if (current.panelId && onOpenPanel) onOpenPanel(current.panelId);
                  }}
                >
                  {current.actionLabel}
                </ActionButton>
              </div>
            )}
        </SurfaceCard>

        {/* Keyboard Controls Reference */}
        <SurfaceCard padding="sm" className="bg-[var(--bg-1)] text-xs text-[var(--text-2)] flex items-center gap-2.5 flex-wrap">
          <Keyboard className="w-4 h-4 text-[var(--gold)] shrink-0" />
          <span>
            <strong className="text-[var(--text-1)]">Space</strong> Duraklat ·{' '}
            <strong className="text-[var(--text-1)]">WASD</strong> Harita ·{' '}
            <strong className="text-[var(--text-1)]">Sağ Tık</strong> Hızlı Yürüyüş ·{' '}
            <strong className="text-[var(--text-1)]">Esc</strong> Kapat · Tüm panellerde{' '}
            <strong className="text-[var(--gold-hi)]">Rehber</strong> butonu mevcuttur.
          </span>
        </SurfaceCard>

        <div className="flex items-center justify-between pt-1">
          <ActionButton
            variant="secondary"
            disabled={step === 0}
            icon={<ChevronLeft className="w-4 h-4" />}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            Geri
          </ActionButton>

          {step < STEPS.length - 1 ? (
            <ActionButton
              variant="primary"
              onClick={() => setStep((s) => s + 1)}
            >
              <span>İleri</span>
              <ChevronRight className="w-4 h-4" />
            </ActionButton>
          ) : (
            <ActionButton variant="primary" onClick={onClose}>
              Harekâta Dön
            </ActionButton>
          )}
        </div>
      </div>
    </PanelShell>
  );
};
