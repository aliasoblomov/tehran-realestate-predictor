"use client";

import { useState, useCallback, useEffect } from "react";
import {
  Home,
  Building2,
  Ruler,
  BedDouble,
  Calendar,
  Layers,
  CheckSquare,
  ChevronRight,
  ChevronLeft,
  Zap,
  MapPin,
  ArrowUpDown,
  Car,
  Package,
  Minus,
  Plus,
  Pencil,
} from "lucide-react";
import { getTopCandidates } from "../utils/neighborhoods";

// ─── Utilities: Persian Digits ────────────────────────────────────────────────
export function toPersianDigits(n: number | string): string {
  if (n === null || n === undefined) return "";
  const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(n).replace(/\d/g, (d) => persianDigits[parseInt(d, 10)]);
}

function toAsciiDigits(str: string): string {
  return str
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

const CURRENT_JALALI_YEAR = 1405;

function formatFloorLabel(floor: number): string {
  if (floor === -1) return "زیرهمکف";
  if (floor === 0) return "همکف";
  if (floor >= 30) return "۳۰+";
  return `طبقه ${toPersianDigits(floor)}`;
}

// ─── Types ────────────────────────────────────────────────────────────────────
export interface FormValues {
  area: number;
  building_age: number;
  total_floors: number;
  floor_num: number;
  unit_per_floor: number;
  rooms_count: number;
  has_elevator: boolean;
  has_parking: boolean;
  is_villa: boolean;
  has_storage: boolean;
}

interface PredictionFormProps {
  selectedLocation: { lat: number; lon: number } | null;
  onSubmit: (values: FormValues, selectedSlug?: string) => void;
  isLoading: boolean;
  isLocked?: boolean;
  onEdit?: () => void;
  resultData?: { region_id: number; neighborhood_name: string };
  addressName?: string;
}

type Step = "basics" | "building" | "amenities" | "review";
const STEPS: Step[] = ["basics", "building", "amenities", "review"];

const STEP_META: Record<Step, { label: string; shortLabel: string; icon: React.ReactNode }> = {
  basics:    { label: "مشخصات پایه",   shortLabel: "پایه",     icon: <Home size={13} /> },
  building:  { label: "ساختمان",       shortLabel: "ساختمان",  icon: <Layers size={13} /> },
  amenities: { label: "امکانات",       shortLabel: "امکانات",  icon: <CheckSquare size={13} /> },
  review:    { label: "تأیید و ارزیابی", shortLabel: "ارزیابی", icon: <Zap size={13} /> },
};

const DEFAULT: FormValues = {
  area: 100,
  building_age: 10,
  total_floors: 5,
  floor_num: 2,
  unit_per_floor: 2,
  rooms_count: 2,
  has_elevator: true,
  has_parking: true,
  is_villa: false,
  has_storage: true,
};

// ─── Shared Micro-Components ──────────────────────────────────────────────────
function Spinner() {
  return (
    <div
      style={{
        width: "16px",
        height: "16px",
        border: "2px solid rgba(255,255,255,0.22)",
        borderTopColor: "#fff",
        borderRadius: "50%",
        flexShrink: 0,
      }}
      className="animate-spin-slow"
    />
  );
}

function StepBar({ current, onSelect }: { current: Step; onSelect: (s: Step) => void }) {
  const currentIdx = STEPS.indexOf(current);
  const pct = ((currentIdx + 1) / STEPS.length) * 100;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {/* Interactive step pills */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "4px",
        }}
      >
        {STEPS.map((s, idx) => {
          const isActive = s === current;
          const isDone = idx < currentIdx;
          return (
            <button
              key={s}
              type="button"
              onClick={() => onSelect(s)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px",
                padding: "6px 4px",
                borderRadius: "9px",
                border: isActive
                  ? "1px solid rgba(249,115,22,0.45)"
                  : "1px solid transparent",
                background: isActive
                  ? "rgba(249,115,22,0.12)"
                  : isDone
                  ? "rgba(255,255,255,0.035)"
                  : "transparent",
                color: isActive ? "#f97316" : isDone ? "#cbd5e1" : "#64748b",
                fontSize: "0.68rem",
                fontWeight: isActive ? 800 : 600,
                cursor: "pointer",
                transition: "all 0.18s ease",
                whiteSpace: "nowrap",
              }}
            >
              <span
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.6rem",
                  fontWeight: 800,
                  background: isActive
                    ? "#f97316"
                    : isDone
                    ? "rgba(45,212,191,0.18)"
                    : "rgba(255,255,255,0.06)",
                  color: isActive ? "#0f1117" : isDone ? "#2dd4bf" : "#64748b",
                  flexShrink: 0,
                }}
              >
                {toPersianDigits(idx + 1)}
              </span>
              <span>{STEP_META[s].shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Slim progress bar */}
      <div
        style={{
          height: "3px",
          borderRadius: "100px",
          background: "rgba(255,255,255,0.06)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: "linear-gradient(90deg, #f59e0b, #e05a3d)",
            borderRadius: "100px",
            transition: "width 0.35s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
    </div>
  );
}

function FieldLabel({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px",
        marginBottom: "8px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <span style={{ color: "#f97316", display: "inline-flex" }}>{icon}</span>
        <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#e2e8f0" }}>
          {title}
        </span>
      </div>
      {hint && (
        <span style={{ fontSize: "0.66rem", fontWeight: 600, color: "#64748b" }}>
          {hint}
        </span>
      )}
    </div>
  );
}

function CompactStepper({
  label,
  value,
  displayValue,
  min,
  max,
  step = 1,
  onChange,
  id,
}: {
  label?: string;
  value: number;
  displayValue?: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  id?: string;
}) {
  const canDec = value > min;
  const canInc = value < max;

  const btnStyle = (enabled: boolean): React.CSSProperties => ({
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    background: enabled ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.02)",
    border: enabled ? "1px solid rgba(255,255,255,0.1)" : "1px solid rgba(255,255,255,0.04)",
    color: enabled ? "#e2e8f0" : "#334155",
    cursor: enabled ? "pointer" : "not-allowed",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    transition: "all 0.15s ease",
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px", flex: 1, minWidth: 0 }}>
      {label && (
        <span style={{ fontSize: "0.68rem", color: "#94a3b8", fontWeight: 700, textAlign: "center" }}>
          {label}
        </span>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "6px",
          background: "rgba(15,17,23,0.55)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "12px",
          padding: "4px",
        }}
      >
        {/* Right button in RTL = Increment (+) feels natural; Left = Decrement (−) */}
        <button
          type="button"
          disabled={!canInc}
          onClick={() => onChange(Math.min(max, value + step))}
          style={btnStyle(canInc)}
          aria-label="افزایش"
        >
          <Plus size={15} />
        </button>

        <div
          id={id}
          style={{
            flex: 1,
            textAlign: "center",
            fontWeight: 800,
            fontSize: "0.92rem",
            color: "#f8fafc",
            whiteSpace: "nowrap",
            padding: "0 4px",
          }}
        >
          {displayValue ?? toPersianDigits(value)}
        </div>

        <button
          type="button"
          disabled={!canDec}
          onClick={() => onChange(Math.max(min, value - step))}
          style={btnStyle(canDec)}
          aria-label="کاهش"
        >
          <Minus size={15} />
        </button>
      </div>
    </div>
  );
}

function QuickChip({
  label,
  selected,
  onClick,
  id,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      style={{
        background: selected ? "rgba(249,115,22,0.16)" : "rgba(255,255,255,0.03)",
        border: selected ? "1px solid rgba(249,115,22,0.55)" : "1px solid rgba(255,255,255,0.07)",
        borderRadius: "9px",
        padding: "6px 10px",
        cursor: "pointer",
        fontSize: "0.72rem",
        fontWeight: selected ? 800 : 600,
        color: selected ? "#f97316" : "#94a3b8",
        transition: "all 0.15s ease",
        flex: "1 1 auto",
        textAlign: "center",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  );
}

function AmenityRow({
  icon,
  label,
  sub,
  value,
  onChange,
  id,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  value: boolean;
  onChange: (v: boolean) => void;
  id?: string;
}) {
  return (
    <div
      id={id}
      style={{
        background: value ? "rgba(249,115,22,0.04)" : "rgba(255,255,255,0.02)",
        border: value ? "1px solid rgba(249,115,22,0.22)" : "1px solid rgba(255,255,255,0.07)",
        borderRadius: "14px",
        padding: "12px 14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        transition: "all 0.18s ease",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
        <div
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "10px",
            background: value ? "rgba(249,115,22,0.14)" : "rgba(255,255,255,0.04)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: value ? "#f97316" : "#64748b",
            flexShrink: 0,
            transition: "all 0.18s ease",
          }}
        >
          {icon}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#f1f5f9" }}>
            {label}
          </div>
          <div style={{ fontSize: "0.66rem", color: "#64748b", marginTop: "2px" }}>
            {sub}
          </div>
        </div>
      </div>

      {/* Fixed-dimension segmented toggle (zero layout jitter) */}
      <div
        style={{
          background: "rgba(15,17,23,0.65)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "10px",
          padding: "3px",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "3px",
          flexShrink: 0,
          width: "112px",
        }}
      >
        <button
          type="button"
          onClick={() => onChange(true)}
          style={{
            background: value ? "linear-gradient(135deg, #22c55e, #16a34a)" : "transparent",
            color: value ? "#ffffff" : "#64748b",
            border: "1px solid transparent",
            borderRadius: "7px",
            padding: "6px 0",
            fontSize: "0.72rem",
            fontWeight: 800,
            cursor: "pointer",
            transition: "all 0.18s ease",
          }}
        >
          دارد
        </button>
        <button
          type="button"
          onClick={() => onChange(false)}
          style={{
            background: !value ? "rgba(244,63,94,0.18)" : "transparent",
            color: !value ? "#fb7185" : "#64748b",
            border: !value ? "1px solid rgba(244,63,94,0.35)" : "1px solid transparent",
            borderRadius: "7px",
            padding: "6px 0",
            fontSize: "0.72rem",
            fontWeight: 800,
            cursor: "pointer",
            transition: "all 0.18s ease",
          }}
        >
          ندارد
        </button>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function PredictionForm({
  selectedLocation,
  onSubmit,
  isLoading,
  isLocked,
  onEdit,
  resultData,
  addressName,
}: PredictionFormProps) {
  const [step, setStep] = useState<Step>("basics");
  const [vals, setVals] = useState<FormValues>(DEFAULT);
  const [areaText, setAreaText] = useState<string>(toPersianDigits(DEFAULT.area));

  const candidates = selectedLocation
    ? getTopCandidates(selectedLocation.lat, selectedLocation.lon, 3)
    : [];

  const [selectedSlug, setSelectedSlug] = useState<string>("");

  useEffect(() => {
    if (candidates.length > 0) {
      setSelectedSlug(candidates[0].slug);
    } else {
      setSelectedSlug("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocation?.lat, selectedLocation?.lon]);

  const set = useCallback(<K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setVals((prev) => {
      const next = { ...prev, [key]: value };
      // Enforce total_floors >= floor_num
      if (key === "floor_num" && typeof value === "number") {
        if (value > 0 && next.total_floors < value) {
          next.total_floors = value;
        }
      }
      if (key === "total_floors" && typeof value === "number") {
        if (prev.floor_num > 0 && value < prev.floor_num) {
          next.floor_num = value;
        }
      }
      // Keep areaText synced when updated programmatically
      if (key === "area" && typeof value === "number") {
        setAreaText(toPersianDigits(value));
      }
      return next;
    });
  }, []);

  const handleAreaInputChange = (raw: string) => {
    const ascii = toAsciiDigits(raw).replace(/[^0-9]/g, "");
    if (ascii === "") {
      setAreaText("");
      setVals((prev) => ({ ...prev, area: 0 }));
      return;
    }
    const num = Math.min(1000, parseInt(ascii, 10));
    setAreaText(toPersianDigits(num));
    setVals((prev) => ({ ...prev, area: num }));
  };

  const handleAreaBlur = () => {
    const clamped = Math.max(20, Math.min(1000, vals.area || 100));
    set("area", clamped);
  };

  const goNext = useCallback(() => {
    if (step === "basics" && (!vals.area || vals.area < 20)) {
      set("area", 20);
    }
    const idx = STEPS.indexOf(step);
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1]);
  }, [step, vals.area, set]);

  const goPrev = useCallback(() => {
    const idx = STEPS.indexOf(step);
    if (idx > 0) setStep(STEPS[idx - 1]);
  }, [step]);

  const canProceed = !!selectedLocation && vals.area >= 20;

  // ── Locked Summary View (after evaluation completes) ───────────────────────
  if (isLocked && resultData) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "14px", padding: "4px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: "0.95rem", fontWeight: 900, color: "#edf2f7", display: "flex", alignItems: "center", gap: "6px" }}>
            <MapPin size={17} color="#2dd4bf" />
            مشخصات ملک ارزیابی‌شده
          </div>
          <button
            className="no-print"
            onClick={onEdit}
            style={{
              background: "rgba(249,115,22,0.12)",
              border: "1px solid rgba(249,115,22,0.3)",
              borderRadius: "100px",
              padding: "5px 12px",
              color: "#f97316",
              fontSize: "0.72rem",
              fontWeight: 800,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <Pencil size={12} />
            ویرایش
          </button>
        </div>

        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: "14px", padding: "14px" }}>
          <div style={{ fontSize: "0.8rem", color: "#9ab0c7", fontWeight: 700, marginBottom: "12px", lineHeight: 1.6 }}>
            📍 {addressName || `تهران، منطقه ${toPersianDigits(resultData.region_id)}، محله ${resultData.neighborhood_name}`}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", fontSize: "0.74rem", color: "#edf2f7", fontWeight: 700 }}>
            <span style={{ background: "rgba(255,255,255,0.05)", padding: "5px 10px", borderRadius: "8px" }}>
              {vals.is_villa ? "ویلایی" : "آپارتمان"}
            </span>
            <span style={{ background: "rgba(255,255,255,0.05)", padding: "5px 10px", borderRadius: "8px" }}>
              {toPersianDigits(vals.area)} مترمربع
            </span>
            <span style={{ background: "rgba(255,255,255,0.05)", padding: "5px 10px", borderRadius: "8px" }}>
              {vals.rooms_count >= 5 ? "۵+ خواب" : `${toPersianDigits(vals.rooms_count)} خواب`}
            </span>
            <span style={{ background: "rgba(255,255,255,0.05)", padding: "5px 10px", borderRadius: "8px" }}>
              {vals.building_age === 0 ? "نوساز" : `${toPersianDigits(vals.building_age)} سال ساخت`}
            </span>
            {!vals.is_villa && (
              <span style={{ background: "rgba(255,255,255,0.05)", padding: "5px 10px", borderRadius: "8px" }}>
                {formatFloorLabel(vals.floor_num)} از {toPersianDigits(vals.total_floors)}
              </span>
            )}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "10px", fontSize: "0.7rem", color: "#64748b" }}>
            {vals.has_elevator && <span>✓ آسانسور</span>}
            {vals.has_parking && <span>✓ پارکینگ</span>}
            {vals.has_storage && <span>✓ انباری</span>}
          </div>
        </div>
      </div>
    );
  }

  // ── Step Content Definitions ───────────────────────────────────────────────
  const builtYear = CURRENT_JALALI_YEAR - vals.building_age;

  const stepContent: Record<Step, React.ReactNode> = {
    // ── Step 1: مشخصات پایه (نوع ملک + متراژ + اتاق خواب) ───────────────────
    basics: (
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {/* 1. Property Type (Segmented 2-col card) */}
        <div>
          <FieldLabel icon={<Home size={14} />} title="نوع ملک" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            {[
              { isVilla: false, id: "type-apartment", label: "آپارتمان", sub: "واحد مسکونی", icon: <Building2 size={18} /> },
              { isVilla: true,  id: "type-villa",     label: "ویلایی",   sub: "خانه مستقل",  icon: <Home size={18} /> },
            ].map((item) => {
              const selected = vals.is_villa === item.isVilla;
              return (
                <button
                  key={item.id}
                  id={item.id}
                  type="button"
                  onClick={() => set("is_villa", item.isVilla)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "11px 12px",
                    borderRadius: "13px",
                    background: selected
                      ? "linear-gradient(135deg, rgba(249,115,22,0.15), rgba(245,158,11,0.06))"
                      : "rgba(255,255,255,0.025)",
                    border: selected
                      ? "1.5px solid rgba(249,115,22,0.55)"
                      : "1px solid rgba(255,255,255,0.07)",
                    cursor: "pointer",
                    textAlign: "right",
                    transition: "all 0.16s ease",
                  }}
                >
                  <div
                    style={{
                      width: "34px",
                      height: "34px",
                      borderRadius: "9px",
                      background: selected ? "rgba(249,115,22,0.16)" : "rgba(255,255,255,0.04)",
                      color: selected ? "#f97316" : "#64748b",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {item.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: "0.82rem", fontWeight: 800, color: selected ? "#f8fafc" : "#94a3b8" }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: "0.62rem", color: "#64748b", marginTop: "1px" }}>
                      {item.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Area Input (Clean Numeric Stepper + Direct Persian Typing + Quick Chips) */}
        <div>
          <FieldLabel icon={<Ruler size={14} />} title="متراژ زیربنا" hint="۲۰ تا ۱۰۰۰ متر" />
          <div
            style={{
              background: "rgba(255,255,255,0.025)",
              border: "1px solid rgba(255,255,255,0.07)",
              borderRadius: "14px",
              padding: "10px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            {/* Unified input + stepper bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "rgba(15,17,23,0.65)",
                border: "1px solid rgba(255,255,255,0.09)",
                borderRadius: "11px",
                padding: "4px",
              }}
            >
              <button
                type="button"
                onClick={() => set("area", Math.min(1000, (vals.area || 100) + 5))}
                disabled={vals.area >= 1000}
                style={{
                  width: "38px",
                  height: "38px",
                  borderRadius: "9px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: vals.area >= 1000 ? "#334155" : "#e2e8f0",
                  cursor: vals.area >= 1000 ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
                aria-label="افزایش متراژ"
              >
                <Plus size={15} />
              </button>

              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <input
                  id="area-input"
                  type="text"
                  inputMode="numeric"
                  value={areaText}
                  onChange={(e) => handleAreaInputChange(e.target.value)}
                  onBlur={handleAreaBlur}
                  placeholder="۱۰۰"
                  style={{
                    width: "76px",
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    textAlign: "center",
                    fontSize: "1.25rem",
                    fontWeight: 900,
                    color: "#f97316",
                    fontFamily: "inherit",
                  }}
                />
                <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 700 }}>
                  مترمربع
                </span>
              </div>

              <button
                type="button"
                onClick={() => set("area", Math.max(20, (vals.area || 100) - 5))}
                disabled={vals.area <= 20}
                style={{
                  width: "38px",
                  height: "38px",
                  borderRadius: "9px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: vals.area <= 20 ? "#334155" : "#e2e8f0",
                  cursor: vals.area <= 20 ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
                aria-label="کاهش متراژ"
              >
                <Minus size={15} />
              </button>
            </div>

            {/* Clean quick-select chips */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "5px" }}>
              {[60, 85, 100, 120, 150, 200].map((v) => (
                <QuickChip
                  key={v}
                  id={`area-quick-${v}`}
                  label={toPersianDigits(v)}
                  selected={vals.area === v}
                  onClick={() => set("area", v)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 3. Rooms Count (Clean Full-Width Segmented Control) */}
        <div>
          <FieldLabel icon={<BedDouble size={14} />} title="تعداد اتاق خواب" />
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, 1fr)",
              gap: "5px",
              background: "rgba(15,17,23,0.55)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: "12px",
              padding: "4px",
            }}
          >
            {[1, 2, 3, 4, 5].map((n) => {
              const selected = vals.rooms_count === n;
              return (
                <button
                  key={n}
                  id={`rooms-${n}`}
                  type="button"
                  onClick={() => set("rooms_count", n)}
                  style={{
                    padding: "9px 4px",
                    borderRadius: "9px",
                    background: selected
                      ? "linear-gradient(135deg, rgba(249,115,22,0.22), rgba(245,158,11,0.12))"
                      : "transparent",
                    border: selected
                      ? "1px solid rgba(249,115,22,0.55)"
                      : "1px solid transparent",
                    color: selected ? "#f97316" : "#94a3b8",
                    fontSize: "0.82rem",
                    fontWeight: selected ? 800 : 600,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {n === 5 ? "۵+" : toPersianDigits(n)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    ),

    // ── Step 2: مشخصات ساختمان (سن بنا + طبقه و تعداد واحد) ──────────────────
    building: (
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {/* 1. Building Age with Jalali Year Equivalent */}
        <div>
          <FieldLabel
            icon={<Calendar size={14} />}
            title="سن بنا"
            hint={vals.building_age === 0 ? `نوساز · سال ${toPersianDigits(CURRENT_JALALI_YEAR)}` : `ساخت سال ${toPersianDigits(builtYear)}`}
          />
          <div
            style={{
              background: "rgba(255,255,255,0.025)",
              border: "1px solid rgba(255,255,255,0.07)",
              borderRadius: "14px",
              padding: "10px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <CompactStepper
              id="age-stepper"
              value={vals.building_age}
              displayValue={
                vals.building_age === 0
                  ? "نوساز (کلیدنخورده)"
                  : vals.building_age >= 40
                  ? "۴۰+ سال"
                  : `${toPersianDigits(vals.building_age)} سال`
              }
              min={0}
              max={40}
              onChange={(v) => set("building_age", v)}
            />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "5px" }}>
              {[
                { v: 0, label: "نوساز" },
                { v: 5, label: "۵ سال" },
                { v: 10, label: "۱۰ سال" },
                { v: 15, label: "۱۵ سال" },
                { v: 25, label: "۲۵ سال" },
              ].map((item) => (
                <QuickChip
                  key={item.v}
                  label={item.label}
                  selected={vals.building_age === item.v}
                  onClick={() => set("building_age", item.v)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 2. Floor & Building Structure */}
        {!vals.is_villa ? (
          <div>
            <FieldLabel icon={<Layers size={14} />} title="طبقه و ساختار ساختمان" />
            <div
              style={{
                background: "rgba(255,255,255,0.025)",
                border: "1px solid rgba(255,255,255,0.07)",
                borderRadius: "14px",
                padding: "10px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              {/* Unit Floor: Clean Stepper + Quick Chips (no 23-button scrollable wall!) */}
              <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                <CompactStepper
                  label="طبقه واحد"
                  id="unit-floor-stepper"
                  value={vals.floor_num}
                  displayValue={formatFloorLabel(vals.floor_num)}
                  min={-1}
                  max={30}
                  onChange={(v) => set("floor_num", v)}
                />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "4px" }}>
                  {[
                    { v: 0, label: "همکف" },
                    { v: 1, label: "۱" },
                    { v: 2, label: "۲" },
                    { v: 3, label: "۳" },
                    { v: 4, label: "۴" },
                    { v: 5, label: "۵" },
                  ].map((opt) => (
                    <QuickChip
                      key={opt.v}
                      label={opt.label}
                      selected={vals.floor_num === opt.v}
                      onClick={() => set("floor_num", opt.v)}
                    />
                  ))}
                </div>
              </div>

              <div style={{ height: "1px", background: "rgba(255,255,255,0.06)" }} />

              {/* Total Floors & Units per Floor side by side */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <CompactStepper
                  label="کل طبقات"
                  id="total-floors"
                  value={vals.total_floors}
                  displayValue={`${toPersianDigits(vals.total_floors)} طبقه`}
                  min={Math.max(1, vals.floor_num > 0 ? vals.floor_num : 1)}
                  max={35}
                  onChange={(v) => set("total_floors", v)}
                />
                <CompactStepper
                  label="واحد در هر طبقه"
                  id="unit-per-floor"
                  value={vals.unit_per_floor}
                  displayValue={`${toPersianDigits(vals.unit_per_floor)} واحد`}
                  min={1}
                  max={10}
                  onChange={(v) => set("unit_per_floor", v)}
                />
              </div>
            </div>
          </div>
        ) : (
          <div>
            <FieldLabel icon={<Layers size={14} />} title="تعداد طبقات بنای ویلایی" />
            <div
              style={{
                background: "rgba(255,255,255,0.025)",
                border: "1px solid rgba(255,255,255,0.07)",
                borderRadius: "14px",
                padding: "12px",
              }}
            >
              <CompactStepper
                id="total-floors"
                value={vals.total_floors}
                displayValue={`${toPersianDigits(vals.total_floors)} طبقه`}
                min={1}
                max={6}
                onChange={(v) => set("total_floors", v)}
              />
            </div>
          </div>
        )}
      </div>
    ),

    // ── Step 3: امکانات ملک ──────────────────────────────────────────────────
    amenities: (
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <FieldLabel icon={<CheckSquare size={14} />} title="امکانات و تجهیزات ملک" />
        <AmenityRow
          id="toggle-elevator"
          icon={<ArrowUpDown size={17} />}
          label="آسانسور"
          sub="تأثیر مستقیم بر ارزش طبقات بالاتر"
          value={vals.has_elevator}
          onChange={(v) => set("has_elevator", v)}
        />
        <AmenityRow
          id="toggle-parking"
          icon={<Car size={17} />}
          label="پارکینگ اختصاصی"
          sub="جای پارک سندی یا اختصاصی"
          value={vals.has_parking}
          onChange={(v) => set("has_parking", v)}
        />
        <AmenityRow
          id="toggle-storage"
          icon={<Package size={17} />}
          label="انباری"
          sub="فضای ذخیره‌سازی اختصاصی واحد"
          value={vals.has_storage}
          onChange={(v) => set("has_storage", v)}
        />
      </div>
    ),

    // ── Step 4: تأیید محله و ارزیابی ─────────────────────────────────────────
    review: (
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {/* Nearest 3 Neighborhoods */}
        {selectedLocation && candidates.length > 0 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "7px",
              background: "rgba(249,115,22,0.05)",
              border: "1px solid rgba(249,115,22,0.28)",
              borderRadius: "14px",
              padding: "10px 12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <MapPin size={13} color="#f97316" />
                <span style={{ fontSize: "0.74rem", fontWeight: 800, color: "#f97316" }}>
                  انتخاب محله (۳ نزدیک‌ترین)
                </span>
              </div>
              <span style={{ fontSize: "0.62rem", color: "#94a3b8" }}>براساس پین نقشه</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
              {candidates.map((c, idx) => {
                const isSelected = selectedSlug ? selectedSlug === c.slug : idx === 0;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => setSelectedSlug(c.slug)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "10px",
                      background: isSelected
                        ? "linear-gradient(135deg, rgba(249,115,22,0.2), rgba(245,158,11,0.08))"
                        : "rgba(255,255,255,0.03)",
                      border: isSelected
                        ? "1.5px solid #f97316"
                        : "1px solid rgba(255,255,255,0.06)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <div
                        style={{
                          width: "13px",
                          height: "13px",
                          borderRadius: "50%",
                          border: isSelected ? "4px solid #f97316" : "1.5px solid #64748b",
                          background: isSelected ? "#fff" : "transparent",
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontSize: "0.78rem",
                          fontWeight: isSelected ? 800 : 600,
                          color: isSelected ? "#f8fafc" : "#cbd5e1",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {c.name}
                      </span>
                      {idx === 0 && (
                        <span
                          style={{
                            fontSize: "0.58rem",
                            fontWeight: 800,
                            background: "rgba(34,197,94,0.15)",
                            color: "#4ade80",
                            border: "1px solid rgba(34,197,94,0.3)",
                            borderRadius: "100px",
                            padding: "2px 7px",
                            flexShrink: 0,
                          }}
                        >
                          نزدیک‌ترین
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "0.62rem", color: isSelected ? "#f97316" : "#64748b", flexShrink: 0 }}>
                      <span>منطقه {toPersianDigits(c.region_id)}</span>
                      <span style={{ margin: "0 4px", opacity: 0.5 }}>·</span>
                      <span style={{ direction: "ltr", display: "inline-block" }}>
                        {toPersianDigits(c.distance_km)} km
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact 2-column Summary Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "6px",
          }}
        >
          {[
            { label: "نوع ملک", value: vals.is_villa ? "ویلایی" : "آپارتمان", targetStep: "basics" as Step },
            { label: "متراژ", value: `${toPersianDigits(vals.area)} مترمربع`, targetStep: "basics" as Step },
            { label: "اتاق خواب", value: vals.rooms_count >= 5 ? "۵+ خواب" : `${toPersianDigits(vals.rooms_count)} خواب`, targetStep: "basics" as Step },
            { label: "سن بنا", value: vals.building_age === 0 ? "نوساز" : `${toPersianDigits(vals.building_age)} سال (${toPersianDigits(builtYear)})`, targetStep: "building" as Step },
            ...(!vals.is_villa
              ? [
                  { label: "طبقه", value: `${formatFloorLabel(vals.floor_num)} از ${toPersianDigits(vals.total_floors)}`, targetStep: "building" as Step },
                  { label: "واحد در طبقه", value: `${toPersianDigits(vals.unit_per_floor)} واحد`, targetStep: "building" as Step },
                ]
              : [
                  { label: "تعداد طبقات", value: `${toPersianDigits(vals.total_floors)} طبقه`, targetStep: "building" as Step },
                ]),
            {
              label: "امکانات",
              value:
                [
                  vals.has_elevator ? "آسانسور" : null,
                  vals.has_parking ? "پارکینگ" : null,
                  vals.has_storage ? "انباری" : null,
                ]
                  .filter(Boolean)
                  .join("، ") || "بدون امکانات",
              targetStep: "amenities" as Step,
              fullWidth: true,
            },
          ].map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(item.targetStep)}
              title="کلیک برای ویرایش"
              style={{
                gridColumn: item.fullWidth ? "1 / -1" : undefined,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "2px",
                background: "rgba(255,255,255,0.025)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: "10px",
                padding: "8px 10px",
                cursor: "pointer",
                textAlign: "right",
                transition: "border-color 0.15s ease",
              }}
            >
              <span style={{ fontSize: "0.62rem", color: "#64748b", fontWeight: 600 }}>
                {item.label}
              </span>
              <span style={{ fontSize: "0.75rem", color: "#e2e8f0", fontWeight: 800 }}>
                {item.value}
              </span>
            </button>
          ))}
        </div>
      </div>
    ),
  };

  const isReview = step === "review";
  const isFirst = step === "basics";
  const activeSlug = selectedSlug || (candidates.length > 0 ? candidates[0].slug : undefined);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px", height: "100%" }}>
      <StepBar current={step} onSelect={setStep} />

      {!selectedLocation && (
        <div
          style={{
            background: "rgba(245,158,11,0.07)",
            border: "1px solid rgba(245,158,11,0.24)",
            borderRadius: "11px",
            padding: "8px 12px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.73rem",
            color: "#fbbf24",
            fontWeight: 700,
          }}
        >
          <MapPin size={14} color="#f59e0b" style={{ flexShrink: 0 }} />
          <span>ابتدا موقعیت ملک را روی نقشه انتخاب کنید</span>
        </div>
      )}

      {/* Fixed-height step container prevents vertical jumps across steps on mobile & desktop */}
      <div
        key={step}
        style={{
          animation: "fadeUp 0.25s cubic-bezier(0.4,0,0.2,1) both",
          overflowY: "auto",
          height: "390px",
          minHeight: "390px",
          paddingLeft: "2px",
        }}
      >
        {stepContent[step]}
      </div>

      {/* Footer Navigation */}
      <div style={{ display: "flex", gap: "8px", marginTop: "auto" }}>
        {!isFirst && (
          <button
            type="button"
            onClick={goPrev}
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: "12px",
              padding: "11px 16px",
              cursor: "pointer",
              color: "#94a3b8",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              fontSize: "0.8rem",
              fontWeight: 700,
            }}
          >
            <ChevronRight size={15} />
            قبلی
          </button>
        )}

        {!isReview ? (
          <button
            type="button"
            onClick={goNext}
            style={{
              flex: 1,
              background: "linear-gradient(135deg, rgba(249,115,22,0.16), rgba(224,90,61,0.12))",
              border: "1px solid rgba(249,115,22,0.4)",
              borderRadius: "12px",
              padding: "12px",
              cursor: "pointer",
              color: "#fb923c",
              fontSize: "0.85rem",
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              transition: "all 0.2s ease",
            }}
          >
            <span>مرحله بعد</span>
            <ChevronLeft size={16} />
          </button>
        ) : (
          <button
            id="submit-valuation"
            type="button"
            onClick={() => canProceed && !isLoading && onSubmit(vals, activeSlug)}
            disabled={!canProceed || isLoading}
            className="btn-gold"
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              fontSize: "0.9rem",
              padding: "13px",
              opacity: !canProceed ? 0.5 : 1,
              cursor: !canProceed ? "not-allowed" : "pointer",
            }}
          >
            {isLoading ? (
              <>
                <Spinner />
                در حال محاسبه...
              </>
            ) : (
              <>
                <Zap size={15} />
                دریافت ارزیابی هوشمند
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
