import React, { useId } from 'react';
import { Check, MapPin, Sparkles, RotateCcw } from 'lucide-react';
import type { InjectionSite } from '../types/app';
import { INJECTION_SITE_LABELS } from '../utils/calculations';

export interface InjectionMannequinProps {
  selectedSite: InjectionSite;
  suggestedSite: InjectionSite;
  lastUsedSite?: InjectionSite;
  onSelectSite: (site: InjectionSite) => void;
}

interface HotspotConfig {
  site: InjectionSite;
  x: number;
  y: number;
}

/**
 * Anatomical front view (mirror orientation):
 * User's Right side ("Lado direito") is on the viewer's LEFT (x < 150).
 * User's Left side ("Lado esquerdo") is on the viewer's RIGHT (x > 150).
 */
const HOTSPOTS: HotspotConfig[] = [
  { site: 'arm_right', x: 82, y: 134 },
  { site: 'arm_left', x: 218, y: 134 },
  { site: 'abdomen_right_top', x: 130, y: 160 },
  { site: 'abdomen_left_top', x: 170, y: 160 },
  { site: 'abdomen_right_bottom', x: 130, y: 198 },
  { site: 'abdomen_left_bottom', x: 170, y: 198 },
  { site: 'thigh_right', x: 115, y: 270 },
  { site: 'thigh_left', x: 185, y: 270 },
];

const QUICK_GROUPS: Array<{ label: string; sites: InjectionSite[] }> = [
  {
    label: 'Abdômen',
    sites: [
      'abdomen_right_top',
      'abdomen_left_top',
      'abdomen_right_bottom',
      'abdomen_left_bottom',
    ],
  },
  {
    label: 'Coxas & Braços',
    sites: ['thigh_right', 'thigh_left', 'arm_right', 'arm_left'],
  },
];

export const InjectionMannequin: React.FC<InjectionMannequinProps> = ({
  selectedSite,
  suggestedSite,
  lastUsedSite,
  onSelectSite,
}) => {
  const uid = useId().replace(/:/g, '');
  const bodyGradLightId = `mannequin-body-light-${uid}`;
  const bodyGradDarkId = `mannequin-body-dark-${uid}`;

  const selectedInfo = INJECTION_SITE_LABELS[selectedSite];
  const isSelectedSuggested = selectedSite === suggestedSite;
  const isSelectedLastUsed = Boolean(lastUsedSite && selectedSite === lastUsedSite);

  const handleKeyDown = (e: React.KeyboardEvent, site: InjectionSite) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectSite(site);
    }
  };

  return (
    <div className="space-y-3">
      {/* Prominent Selected Site Pill Card */}
      <div className="rounded-2xl border border-[#F5C6D6] bg-[#FDECF1]/90 px-3.5 py-2.5 dark:border-[#572B3B] dark:bg-[#351B25]/85">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E5386B] text-white shadow-xs">
              <MapPin className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9E2B52] dark:text-[#F78CA9]">
                Local selecionado
              </p>
              <p className="text-sm font-bold leading-snug text-[#1A1518] dark:text-[#F8F3F5]">
                {selectedInfo.label}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {isSelectedSuggested && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E6D5F7] bg-[#F5EEFF] px-2 py-0.5 text-[10px] font-semibold text-[#7E3FB2] dark:border-[#4A3361] dark:bg-[#2B1D38] dark:text-[#CFA8FF]">
                <Sparkles className="h-2.5 w-2.5" />
                Sugerido
              </span>
            )}
            {isSelectedLastUsed && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C5D4] bg-[#F8E9F0] px-2 py-0.5 text-[10px] font-semibold text-[#8E4364] dark:border-[#5C3346] dark:bg-[#38202B] dark:text-[#E39BB8]">
                <RotateCcw className="h-2.5 w-2.5" />
                Usado na última dose
              </span>
            )}
            {!isSelectedSuggested && (
              <button
                type="button"
                onClick={() => onSelectSite(suggestedSite)}
                className="inline-flex items-center gap-1 rounded-full border border-[#E6D5F7] bg-[#F5EEFF] px-2 py-0.5 text-[10px] font-semibold text-[#7E3FB2] transition hover:bg-[#EDE0FF] dark:border-[#4A3361] dark:bg-[#2B1D38] dark:text-[#CFA8FF] dark:hover:bg-[#38254A]"
              >
                <Sparkles className="h-2.5 w-2.5" />
                Usar sugerido
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Editorial Body Mannequin Canvas */}
      <div className="relative overflow-hidden rounded-3xl border border-[#F1E0E6] bg-[#FDF7F9] px-3 pt-3 pb-2.5 dark:border-[#33272F] dark:bg-[#130F12]">
        {/* Anatomical Orientation Header */}
        <div className="mb-1 flex items-center justify-between px-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#F1E0E6] bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#6C5D64] dark:border-[#33272F] dark:bg-[#1D171B] dark:text-[#B4A3AB]">
            Lado direito
          </span>
          <span className="text-[10px] font-medium text-[#9A8890] dark:text-[#7D6C74]">
            Visão frontal
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#F1E0E6] bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#6C5D64] dark:border-[#33272F] dark:bg-[#1D171B] dark:text-[#B4A3AB]">
            Lado esquerdo
          </span>
        </div>

        {/* Interactive SVG Figure */}
        <svg
          viewBox="0 0 300 348"
          className="mx-auto block h-auto w-full max-w-[268px] select-none"
          role="group"
          aria-label="Mapa corporal interativo para escolha do local de aplicação"
        >
          <defs>
            <linearGradient id={bodyGradLightId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFBFD" />
              <stop offset="55%" stopColor="#FCEFF4" />
              <stop offset="100%" stopColor="#F8E2EA" />
            </linearGradient>
            <linearGradient id={bodyGradDarkId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2A2026" />
              <stop offset="55%" stopColor="#231A20" />
              <stop offset="100%" stopColor="#1D161B" />
            </linearGradient>
          </defs>

          {/* Soft Studio Halo Behind Figure */}
          <ellipse
            cx="150"
            cy="185"
            rx="108"
            ry="136"
            className="fill-[#FDECF1]/50 dark:fill-[#261B22]/55"
          />

          {/* Subtle Center Anatomical Guide Line */}
          <line
            x1="150"
            y1="72"
            x2="150"
            y2="332"
            strokeDasharray="2 5"
            strokeWidth="1"
            className="stroke-[#E9CFD9] dark:stroke-[#382B33]"
          />

          {/* Head Silhouette */}
          <path
            d="M 150 16 C 162 16 170 26 170 40 C 170 53 162 63 150 64 C 138 63 130 53 130 40 C 130 26 138 16 150 16 Z"
            fill={`url(#${bodyGradLightId})`}
            strokeWidth="1.6"
            className="stroke-[#D7B2C1] dark:hidden"
          />
          <path
            d="M 150 16 C 162 16 170 26 170 40 C 170 53 162 63 150 64 C 138 63 130 53 130 40 C 130 26 138 16 150 16 Z"
            fill={`url(#${bodyGradDarkId})`}
            strokeWidth="1.6"
            className="hidden stroke-[#57414E] dark:block"
          />

          {/* Torso, Arms & Upper Legs Silhouette (Light) */}
          <path
            d="M 141 62 C 140 71 136 76 126 79 C 108 83 92 90 85 104 C 78 118 72 140 66 166 C 62 183 58 200 56 212 C 55 218 61 222 66 220 C 71 218 74 204 79 184 C 84 164 90 142 98 126 C 100 144 105 160 107 174 C 102 190 93 204 92 224 C 91 250 94 284 100 324 C 101 331 110 334 120 334 C 131 334 138 331 139 324 C 141 294 144 262 148 236 C 149 232 151 232 152 236 C 156 262 159 294 161 324 C 162 331 169 334 180 334 C 190 334 199 331 200 324 C 206 284 209 250 208 224 C 207 204 198 190 193 174 C 195 160 200 144 202 126 C 210 142 216 164 221 184 C 226 204 229 218 234 220 C 239 222 245 218 244 212 C 242 200 238 183 234 166 C 228 140 222 118 215 104 C 208 90 192 83 174 79 C 164 76 160 71 159 62 Z"
            fill={`url(#${bodyGradLightId})`}
            strokeWidth="1.6"
            strokeLinejoin="round"
            className="stroke-[#D7B2C1] dark:hidden"
          />

          {/* Torso, Arms & Upper Legs Silhouette (Dark) */}
          <path
            d="M 141 62 C 140 71 136 76 126 79 C 108 83 92 90 85 104 C 78 118 72 140 66 166 C 62 183 58 200 56 212 C 55 218 61 222 66 220 C 71 218 74 204 79 184 C 84 164 90 142 98 126 C 100 144 105 160 107 174 C 102 190 93 204 92 224 C 91 250 94 284 100 324 C 101 331 110 334 120 334 C 131 334 138 331 139 324 C 141 294 144 262 148 236 C 149 232 151 232 152 236 C 156 262 159 294 161 324 C 162 331 169 334 180 334 C 190 334 199 331 200 324 C 206 284 209 250 208 224 C 207 204 198 190 193 174 C 195 160 200 144 202 126 C 210 142 216 164 221 184 C 226 204 229 218 234 220 C 239 222 245 218 244 212 C 242 200 238 183 234 166 C 228 140 222 118 215 104 C 208 90 192 83 174 79 C 164 76 160 71 159 62 Z"
            fill={`url(#${bodyGradDarkId})`}
            strokeWidth="1.6"
            strokeLinejoin="round"
            className="hidden stroke-[#57414E] dark:block"
          />

          {/* Delicate Editorial Anatomical Details */}
          {/* Clavicle hints */}
          <path
            d="M 122 92 Q 136 98 147 95 M 178 92 Q 164 98 153 95"
            fill="none"
            strokeWidth="1.2"
            strokeLinecap="round"
            className="stroke-[#DFC0CD] dark:stroke-[#4C3944]"
          />

          {/* Soft Subcutaneous Zone Guides */}
          {/* Abdomen Zone */}
          <ellipse
            cx="150"
            cy="179"
            rx="38"
            ry="34"
            strokeDasharray="3 4"
            strokeWidth="1.1"
            className="fill-[#E5386B]/[0.04] stroke-[#E0B7C7] dark:fill-[#F45D86]/[0.07] dark:stroke-[#4F3B47]"
          />
          <line
            x1="115"
            y1="179"
            x2="142"
            y2="179"
            strokeWidth="0.9"
            strokeDasharray="2 3"
            className="stroke-[#E3C2CF] dark:stroke-[#4A3742]"
          />
          <line
            x1="158"
            y1="179"
            x2="185"
            y2="179"
            strokeWidth="0.9"
            strokeDasharray="2 3"
            className="stroke-[#E3C2CF] dark:stroke-[#4A3742]"
          />

          {/* Navel Marker */}
          <circle
            cx="150"
            cy="179"
            r="3.2"
            strokeWidth="1.2"
            className="fill-[#F3D5E0] stroke-[#CFA3B4] dark:fill-[#382A32] dark:stroke-[#6A505F]"
          />

          {/* Thigh Zone Guides */}
          <ellipse
            cx="115"
            cy="270"
            rx="16"
            ry="26"
            strokeDasharray="3 4"
            strokeWidth="1"
            className="fill-[#E5386B]/[0.03] stroke-[#E4C2D0] dark:fill-[#F45D86]/[0.05] dark:stroke-[#4A3742]"
          />
          <ellipse
            cx="185"
            cy="270"
            rx="16"
            ry="26"
            strokeDasharray="3 4"
            strokeWidth="1"
            className="fill-[#E5386B]/[0.03] stroke-[#E4C2D0] dark:fill-[#F45D86]/[0.05] dark:stroke-[#4A3742]"
          />

          {/* Subtle Region Labels on Canvas */}
          <text
            x="38"
            y="137"
            textAnchor="middle"
            className="fill-[#9A8890] text-[9px] font-medium dark:fill-[#8B7882]"
          >
            Braços
          </text>
          <text
            x="150"
            y="139"
            textAnchor="middle"
            className="fill-[#9A8890] text-[9px] font-medium dark:fill-[#8B7882]"
          >
            Abdômen
          </text>
          <text
            x="48"
            y="273"
            textAnchor="middle"
            className="fill-[#9A8890] text-[9px] font-medium dark:fill-[#8B7882]"
          >
            Coxas
          </text>

          {/* 8 Interactive Injection Hotspots */}
          {HOTSPOTS.map(({ site, x, y }) => {
            const info = INJECTION_SITE_LABELS[site];
            const isSelected = selectedSite === site;
            const isSuggested = suggestedSite === site;
            const isLastUsed = lastUsedSite === site;

            const statusNotes: string[] = [];
            if (isSelected) statusNotes.push('selecionado');
            if (isSuggested) statusNotes.push('sugerido');
            if (isLastUsed) statusNotes.push('usado na última dose');
            const ariaLabel =
              statusNotes.length > 0
                ? `${info.label} (${statusNotes.join(', ')})`
                : info.label;

            return (
              <g
                key={site}
                role="button"
                tabIndex={0}
                aria-label={ariaLabel}
                aria-pressed={isSelected}
                onClick={() => onSelectSite(site)}
                onKeyDown={(e) => handleKeyDown(e, site)}
                className="group cursor-pointer outline-none focus:outline-none"
              >
                {/* Generous Invisible Hit Target (r = 18 >= 16) */}
                <circle cx={x} cy={y} r={18} fill="transparent" />

                {/* Keyboard Focus Ring */}
                <circle
                  cx={x}
                  cy={y}
                  r={17}
                  fill="none"
                  strokeWidth="2"
                  className="stroke-[#E5386B] opacity-0 transition-opacity group-focus-visible:opacity-100 dark:stroke-[#F45D86]"
                />

                {/* SELECTED STATE */}
                {isSelected && (
                  <>
                    {/* Soft Pulsing Outer Ring */}
                    <circle
                      cx={x}
                      cy={y}
                      r={13}
                      className="fill-[#E5386B]/25 dark:fill-[#F45D86]/30 motion-reduce:hidden"
                    >
                      <animate
                        attributeName="r"
                        values="11;20;11"
                        dur="2.2s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.5;0;0.5"
                        dur="2.2s"
                        repeatCount="indefinite"
                      />
                    </circle>
                    {/* Static Subtle Halo */}
                    <circle
                      cx={x}
                      cy={y}
                      r={14.5}
                      className="fill-[#E5386B]/18 dark:fill-[#F45D86]/22"
                    />
                    {/* Optional Outer Ring Accent if also Suggested or Last Used */}
                    {isSuggested && (
                      <circle
                        cx={x}
                        cy={y}
                        r={15.5}
                        fill="none"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                        className="stroke-[#8A4FBF] dark:stroke-[#CFA8FF]"
                      />
                    )}
                    {!isSuggested && isLastUsed && (
                      <circle
                        cx={x}
                        cy={y}
                        r={15.5}
                        fill="none"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                        className="stroke-[#B56586] dark:stroke-[#E39BB8]"
                      />
                    )}
                    {/* Filled Berry-Rose Dot */}
                    <circle
                      cx={x}
                      cy={y}
                      r={10.5}
                      strokeWidth="2"
                      className="fill-[#E5386B] stroke-white dark:fill-[#F45D86] dark:stroke-[#130F12]"
                    />
                    {/* Crisp White Checkmark */}
                    <path
                      d={`M ${x - 4} ${y + 0.3} L ${x - 1.1} ${y + 3.2} L ${x + 4.3} ${y - 2.8}`}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {/* SUGGESTED NEXT SITE (when not selected) */}
                {!isSelected && isSuggested && (
                  <>
                    <circle
                      cx={x}
                      cy={y}
                      r={13.5}
                      strokeWidth="1.8"
                      className="fill-[#8A4FBF]/15 stroke-[#8A4FBF] transition-colors group-hover:fill-[#8A4FBF]/25 dark:fill-[#CFA8FF]/20 dark:stroke-[#CFA8FF] dark:group-hover:fill-[#CFA8FF]/30"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={7.5}
                      strokeWidth="1.6"
                      className="fill-[#8A4FBF] stroke-white dark:fill-[#CFA8FF] dark:stroke-[#130F12]"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={2.5}
                      className="fill-white dark:fill-[#130F12]"
                    />
                  </>
                )}

                {/* LAST USED SITE (when not selected and not suggested) */}
                {!isSelected && !isSuggested && isLastUsed && (
                  <>
                    <circle
                      cx={x}
                      cy={y}
                      r={12.5}
                      strokeWidth="2"
                      className="fill-[#F8E9F0] stroke-[#B56586] transition-colors group-hover:fill-[#F3D9E5] dark:fill-[#38202B] dark:stroke-[#E39BB8] dark:group-hover:fill-[#492837]"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={4.5}
                      className="fill-[#B56586] dark:fill-[#E39BB8]"
                    />
                  </>
                )}

                {/* DEFAULT UNSELECTED SITE */}
                {!isSelected && !isSuggested && !isLastUsed && (
                  <>
                    <circle
                      cx={x}
                      cy={y}
                      r={10.5}
                      strokeWidth="1.7"
                      className="fill-white stroke-[#CFA3B4] transition-colors group-hover:fill-[#FDECF1] group-hover:stroke-[#E5386B] dark:fill-[#1D171B] dark:stroke-[#6A505F] dark:group-hover:fill-[#351B25] dark:group-hover:stroke-[#F45D86]"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={3.8}
                      className="fill-[#E5386B]/55 transition-colors group-hover:fill-[#E5386B] dark:fill-[#F45D86]/60 dark:group-hover:fill-[#F45D86]"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>

        {/* Compact Legend */}
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-[#F1E0E6]/80 pt-2 text-[11px] font-medium text-[#6C5D64] dark:border-[#33272F] dark:text-[#B4A3AB]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3 w-3 items-center justify-center rounded-full bg-[#E5386B] ring-2 ring-[#E5386B]/25 dark:bg-[#F45D86]" />
            Selecionado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3 w-3 items-center justify-center rounded-full border-2 border-[#8A4FBF] bg-[#F5EEFF] dark:border-[#CFA8FF] dark:bg-[#2B1D38]" />
            Sugerido
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3 w-3 items-center justify-center rounded-full border-2 border-[#B56586] bg-[#F8E9F0] dark:border-[#E39BB8] dark:bg-[#38202B]" />
            Última dose
          </span>
        </div>
      </div>

      {/* Quick-Tap Accessible Site Pills */}
      <div className="space-y-2">
        {QUICK_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              {group.label}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {group.sites.map((site) => {
                const info = INJECTION_SITE_LABELS[site];
                const isSelected = selectedSite === site;
                const isSuggested = suggestedSite === site;
                const isLast = lastUsedSite === site;

                return (
                  <button
                    key={site}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectSite(site)}
                    className={`flex min-h-[36px] items-center justify-between gap-1.5 rounded-full border px-3 py-1.5 text-left text-xs font-semibold transition active:scale-[0.98] ${
                      isSelected
                        ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                        : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] hover:border-[#E5386B]/40 hover:bg-[#FDECF1]/60 dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:border-[#F45D86]/40 dark:hover:bg-[#351B25]/70'
                    }`}
                  >
                    <span className="truncate">{info.short}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {isSuggested && !isSelected && (
                        <span
                          title="Local sugerido"
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-[#8A4FBF] dark:bg-[#CFA8FF]"
                        />
                      )}
                      {isLast && !isSelected && (
                        <span
                          title="Usado na última dose"
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-[#B56586] dark:bg-[#E39BB8]"
                        />
                      )}
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
