'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import Image from 'next/image';
import type { LucideIcon } from 'lucide-react';
import {
  ChevronLeft, ChevronRight, Wand2, Pencil, Check, X,
  RefreshCw, Brush, List, Sparkles, Sofa,
  Armchair, Coffee, Tv, LampFloor, Lamp, LampDesk,
  Library, Flower2, Frame, Shirt, BedDouble, BedSingle,
  Bath, ShowerHead, Monitor, Utensils, Umbrella, Car, Wrench,
  LayoutGrid, Package, Flame, Layers,
} from 'lucide-react';
import type { Photo, ToolJob } from '@/lib/types';
import { resolvePhotoUrl } from '@/lib/api';
import { BeforeAfterSlider, type SliderViewMode } from './BeforeAfterSlider';
import { getRoomFurniture, STAGING_STYLES } from '@/lib/roomFurniture';

const FURNITURE_ICONS: Record<string, LucideIcon> = {
  Sofa, Armchair, Coffee, Tv, LampFloor, Lamp, LampDesk,
  Library, Flower2, Frame, Shirt, BedDouble, BedSingle,
  Bath, ShowerHead, Monitor, Utensils, Umbrella, Car, Wrench,
  LayoutGrid, Package, Flame, Layers, Sparkles,
};

const ROOM_TYPES = [
  'Living Room', 'Bedroom', 'Kitchen', 'Bathroom',
  'Dining Room', 'Balcony', 'Hallway', 'Garage', 'Exterior', 'Other',
];

function normalizeRoomType(input: string): string {
  const s = input.toLowerCase().trim();
  if (ROOM_TYPES.map(r => r.toLowerCase()).includes(s)) {
    return ROOM_TYPES.find(r => r.toLowerCase() === s)!;
  }
  if (/bed\s*room|bed/.test(s) && !/bathroom/.test(s))  return 'Bedroom';
  if (/bath\s*room|toilet|shower|wc/.test(s))            return 'Bathroom';
  if (/kitchen|cook|pantry/.test(s))                     return 'Kitchen';
  if (/living|lounge|sitting|family\s*room|reception/.test(s)) return 'Living Room';
  if (/dining|dinner/.test(s))                           return 'Dining Room';
  if (/balcony|patio|terrace|veranda/.test(s))           return 'Balcony';
  if (/hall(way)?|corridor|entrance|foyer|lobby/.test(s)) return 'Hallway';
  if (/garage|parking|carport/.test(s))                  return 'Garage';
  if (/exterior|garden|yard|outside|outdoor|front\s*door|backyard/.test(s)) return 'Exterior';
  return 'Other';
}

const COLOR_PALETTE = [
  { label: 'White',       hex: '#F8F8F6' },
  { label: 'Cream',       hex: '#FAF0E6' },
  { label: 'Beige',       hex: '#D4B896' },
  { label: 'Warm Gray',   hex: '#9E9A90' },
  { label: 'Charcoal',    hex: '#4A4A4A' },
  { label: 'Navy',        hex: '#1B2A4A' },
  { label: 'Sage',        hex: '#8B9E73' },
  { label: 'Forest',      hex: '#2D5016' },
  { label: 'Terra Cotta', hex: '#C4622D' },
  { label: 'Dusty Rose',  hex: '#C9A9A6' },
  { label: 'Gold',        hex: '#C9A84C' },
  { label: 'Teal',        hex: '#0E7C7B' },
  { label: 'Blush',       hex: '#F2C4CE' },
  { label: 'Olive',       hex: '#6B6B27' },
  { label: 'Slate',       hex: '#5A7A8C' },
  { label: 'Sand',        hex: '#C2B280' },
  { label: 'Rust',        hex: '#8B3A0F' },
  { label: 'Mint',        hex: '#98D8C8' },
];

function getDetectedObjects(photo: Photo, planData: Record<string, unknown> | null): string[] {
  const objects = new Set<string>();

  if (planData && Array.isArray(planData.pieces)) {
    (planData.pieces as Record<string, unknown>[]).forEach(p => {
      if (p.item) objects.add(String(p.item));
    });
  }

  const preserve = photo.analysis?.recommendation?.preserve;
  if (Array.isArray(preserve)) {
    (preserve as string[]).forEach(o => { if (o) objects.add(o); });
  }

  const room = (photo.analysis?.roomType ?? '').toLowerCase();
  const roomDefaults: Record<string, string[]> = {
    bedroom:  ['Bed', 'Wardrobe', 'Nightstand', 'Dresser', 'Curtains', 'Rug', 'Mirror', 'Lighting'],
    living:   ['Sofa', 'Coffee Table', 'TV Unit', 'Bookshelf', 'Armchair', 'Rug', 'Curtains', 'Lighting'],
    kitchen:  ['Cabinets', 'Countertop', 'Sink', 'Appliances', 'Backsplash', 'Flooring', 'Island'],
    bathroom: ['Vanity', 'Mirror', 'Shower', 'Bathtub', 'Tiles', 'Towel Rail', 'Sink', 'Lighting'],
    dining:   ['Dining Table', 'Chairs', 'Chandelier', 'Sideboard', 'Rug', 'Curtains'],
    balcony:  ['Outdoor Furniture', 'Planters', 'Railing', 'Flooring', 'Lighting'],
    hallway:  ['Shoe Cabinet', 'Mirror', 'Coat Rack', 'Flooring', 'Lighting'],
    garage:   ['Storage Shelves', 'Flooring', 'Lighting', 'Workbench'],
    exterior: ['Garden Furniture', 'Plants', 'Pathway', 'Lighting', 'Fencing'],
  };

  for (const [key, items] of Object.entries(roomDefaults)) {
    if (room.includes(key)) { items.forEach(o => objects.add(o)); break; }
  }

  if (objects.size === 0) {
    ['Furniture', 'Flooring', 'Wall Color', 'Lighting', 'Windows', 'Curtains'].forEach(o => objects.add(o));
  }

  return Array.from(objects);
}

interface PhotoSpotlightProps {
  photos: Photo[];
  onSelectPhoto: (photoId: string) => void;
  onLabelRoom: (photoId: string, roomType: string) => Promise<void>;
  onApplySuggestion: (photoId: string, prompt: string) => Promise<void>;
  // Freeform "Edit Image" instructions (object swaps, etc.) — routes to the
  // custom_edit tool instead of whichever guided-action tool the photo happens
  // to already have, since that tool may not allow the requested change.
  onCustomEdit?: (photoId: string, prompt: string, sourceJobId?: string) => Promise<void>;
  toolJobs?: ToolJob[];
  onAcceptJob?: (jobId: string) => Promise<void>;
  onRejectJob?: (jobId: string) => Promise<void>;
  onRejectJobAndRegenerate?: (jobId: string, photoId: string, reason: string) => Promise<void>;
  onTriggerStaging?: (photoId: string, prompt: string) => Promise<void>;
  onTriggerEnhancement?: (photoId: string) => Promise<void>;
}

export function PhotoSpotlight({
  photos,
  onSelectPhoto,
  onLabelRoom,
  onApplySuggestion,
  onCustomEdit,
  toolJobs,
  onAcceptJob,
  onRejectJob,
  onRejectJobAndRegenerate,
  onTriggerStaging,
  onTriggerEnhancement,
}: PhotoSpotlightProps) {
  // Tracked by stable photo _id, not array position — the backend recalculates
  // display order (coverRank, by quality score) on every poll, so the photos
  // array can reorder under the user mid-session. Tracking by index alone meant
  // "position 1" could silently start pointing at a different photo without any
  // per-photo state (toggle buttons, slider mode, etc.) resetting to match.
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(photos[0]?._id ?? null);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [customColor, setCustomColor]   = useState('');
  const [customRoom, setCustomRoom]     = useState('');
  const [labelingBusy, setLabelingBusy] = useState(false);
  const [applyBusy, setApplyBusy]       = useState(false);
  const [enhanceBusy, setEnhanceBusy]   = useState(false);
  const [jobBusy, setJobBusy]           = useState(false);
  // The last image src that actually finished loading, painted as a CSS backdrop
  // behind the main image area. Slow image fetches (and switching between the plain
  // photo view and the before/after slider, which unmount/remount) would otherwise
  // show a blank black void until the new src loads — this keeps the previous frame
  // visible underneath so nothing ever goes fully blank.
  const [lastGoodSrc, setLastGoodSrc]   = useState<string | null>(null);


  // Image edit panel (top-right "Edit Image" button)
  const [showImageEdit, setShowImageEdit]         = useState(false);
  const [imageEditTab, setImageEditTab]           = useState<'objects' | 'canvas'>('objects');
  const [selectedObjects, setSelectedObjects]     = useState<string[]>([]);
  const [objectPrompt, setObjectPrompt]           = useState('');
  const [feasibility, setFeasibility]             = useState<null | 'checking' | 'ready'>(null);
  const [canvasPrompt, setCanvasPrompt]           = useState('');
  const [canvasHasDrawing, setCanvasHasDrawing]   = useState(false);
  const [imageEditBusy, setImageEditBusy]         = useState(false);

  // Image suggestion review — "Edit" panel (text instruction) + Regenerate flow
  const [showImageRegenPanel, setShowImageRegenPanel] = useState(false);
  const [imageRegenPrompt, setImageRegenPrompt]       = useState('');
  const [imageRegenLoading, setImageRegenLoading]     = useState(false);

  // Furniture picker
  const [showFurniturePicker, setShowFurniturePicker]     = useState(false);
  const [selectedFurnitureIds, setSelectedFurnitureIds]   = useState<Set<string>>(new Set());
  const [pickerStyle, setPickerStyle]                     = useState<string>('modern');
  const [furniturePickerBusy, setFurniturePickerBusy]     = useState(false);

  // Switch-back-to-original / switch-to-generated toggle for the before/after slider
  const [imageViewMode, setImageViewMode] = useState<SliderViewMode>('slider');
  const [lastImageJobId, setLastImageJobId] = useState<string | null>(null);

  // Persistent post-accept comparison toggle — once an edit has been accepted, the photo's
  // *bytes* change but its URL stays the same, so we keep a separate "before" view sourced
  // from the stable originalUrl snapshot the backend preserves. This survives reloads.
  const [acceptedViewMode, setAcceptedViewMode] = useState<'original' | 'generated'>('generated');

  const imageContainerRef      = useRef<HTMLDivElement>(null);
  const canvasRef              = useRef<HTMLCanvasElement>(null);
  const isDrawingRef           = useRef(false);
  const lastPointRef           = useRef<{ x: number; y: number } | null>(null);
  const autoAcceptNextPlanRef  = useRef(false);

  const idIndex       = photos.findIndex(p => p._id === selectedPhotoId);
  const clampedIndex  = idIndex >= 0 ? idIndex : 0;
  const photo         = photos[clampedIndex];
  const { room: pickerRoom, items: furnitureItems } = getRoomFurniture(photo?.analysis?.roomType ?? null);

  // If the selected photo disappears from the array (deleted, or not found yet on
  // first mount), fall back to whichever photo now occupies the first slot.
  useEffect(() => {
    if (photos.length > 0 && !photos.some(p => p._id === selectedPhotoId)) {
      setSelectedPhotoId(photos[0]._id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos, selectedPhotoId]);

  // Active job derivation (exclude accepted/rejected)
  const _photoJobs = (toolJobs ?? []).filter(
    j => j.sourceUrl === photo?.url && !['accepted', 'rejected'].includes(j.status)
  );
  const _activeJob =
    _photoJobs.find(j => j.status === 'ready_for_review' && j.resultType === 'image') ??
    _photoJobs.find(j => j.status === 'ready_for_review') ??
    _photoJobs.find(j => ['queued', 'processing'].includes(j.status));
  const _jobHasPlan =
    _activeJob?.status === 'ready_for_review' &&
    _activeJob?.resultType !== 'image' &&
    !!_activeJob?.resultData;

  // Reset all per-photo state when the photo changes
  useEffect(() => {
    setSelectedColors([]);
    setCustomRoom('');
    setShowImageEdit(false);
    setSelectedObjects([]);
    setObjectPrompt('');
    setCanvasPrompt('');
    setCanvasHasDrawing(false);
    setFeasibility(null);
    setShowImageRegenPanel(false);
    setImageRegenPrompt('');
    setImageRegenLoading(false);
    setImageViewMode('slider');
    setLastImageJobId(null);
    setAcceptedViewMode('generated');
    setShowFurniturePicker(false);
    setSelectedFurnitureIds(new Set());
    setPickerStyle('modern');
    setFurniturePickerBusy(false);
    setLastGoodSrc(photo ? resolvePhotoUrl(photo.url, photo.imageUpdatedAt || photo.updatedAt) : null);
    autoAcceptNextPlanRef.current = false;
  }, [photo?._id]);

  // Auto-accept every plan job immediately — no plan panel is shown to the user.
  useEffect(() => {
    if (_jobHasPlan && _activeJob && onAcceptJob) {
      autoAcceptNextPlanRef.current = false;
      void onAcceptJob(_activeJob._id);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_jobHasPlan]);

  // When a new (or regenerated) image suggestion lands in ready_for_review, clear the
  // regenerate panel/loading state and show the 50/50 before/after comparison split.
  useEffect(() => {
    const imgJob = (toolJobs ?? []).find(
      j => j.sourceUrl === photo?.url && j.status === 'ready_for_review' && j.resultType === 'image'
    );
    if (imgJob && imgJob._id !== lastImageJobId) {
      setLastImageJobId(imgJob._id);
      setImageRegenLoading(false);
      setShowImageRegenPanel(false);
      setImageRegenPrompt('');
      setImageViewMode('slider');
      setFurniturePickerBusy(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolJobs, photo?.url]);

  // Init canvas dimensions when switching to the canvas tab
  useEffect(() => {
    if (showImageEdit && imageEditTab === 'canvas') {
      const t = setTimeout(() => {
        const canvas    = canvasRef.current;
        const container = imageContainerRef.current;
        if (!canvas || !container) return;
        const rect = container.getBoundingClientRect();
        canvas.width  = rect.width;
        canvas.height = rect.height;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        setCanvasHasDrawing(false);
      }, 80);
      return () => clearTimeout(t);
    }
  }, [showImageEdit, imageEditTab]);

  const prev = useCallback(() => {
    const i = Math.max(0, clampedIndex - 1);
    setSelectedPhotoId(photos[i]?._id ?? null);
  }, [clampedIndex, photos]);
  const next = useCallback(() => {
    const i = Math.min(photos.length - 1, clampedIndex + 1);
    setSelectedPhotoId(photos[i]?._id ?? null);
  }, [clampedIndex, photos]);

  if (!photo || photos.length === 0) return null;

  // Derived display state
  const isPending      = photo.status === 'pending';
  const isAnalyzed     = photo.status === 'analyzed';
  // Only a missing room label actually blocks every action — the user must
  // tell us what room it is before we can do anything useful with it.
  // "emptyRoom" and "suitable === false" are informational signals (shown as
  // a banner below), not reasons to hide Enhance/Furniture/Edit — those tools
  // are often exactly what fixes the issue the AI flagged (e.g. blur, low light).
  const needsAttention = isAnalyzed && !photo.analysis?.roomType;
  const hasQualityFlag = isAnalyzed && !needsAttention &&
    (photo.analysis?.emptyRoom || photo.analysis?.suitable === false);
  const hasRoomType    = isAnalyzed && !!photo.analysis?.roomType;

  const activeJob  = _activeJob;
  const jobRunning  = !!activeJob && ['queued', 'processing'].includes(activeJob.status);
  const jobHasImage = activeJob?.status === 'ready_for_review' && activeJob?.resultType === 'image' && !!activeJob?.resultUrl;

  // The plain (non-slider) main image — used post-accept and for the Original/
  // Generated toggle. These can be multi-MB downloads (especially blur-fix
  // recreations), so track whether THIS exact src has actually finished loading
  // (mirrors the pattern in RoomGallery.tsx) instead of assuming it's instant.
  const mainImageSrc = acceptedViewMode === 'original' && photo.originalUrl
    ? resolvePhotoUrl(photo.originalUrl)
    : resolvePhotoUrl(photo.url, photo.imageUpdatedAt || photo.updatedAt);
  const mainImageLoading = !jobHasImage && lastGoodSrc !== mainImageSrc;

  const detectedObjects = getDetectedObjects(photo, (activeJob?.resultData as Record<string, unknown>) ?? null);

  function toggleColor(hex: string) {
    setSelectedColors(prev => {
      if (prev.includes(hex)) return prev.filter(c => c !== hex);
      if (prev.length >= 3)   return [prev[1], prev[2], hex];
      return [...prev, hex];
    });
  }

  // Try to apply a simple edit instruction directly to the plan without calling AI.
  function buildSuggestionPrompt(extra?: string): string {
    const parts: string[] = [];
    if (photo.analysis?.roomType) parts.push(`Room: ${photo.analysis.roomType}`);
    if (selectedColors.length > 0) {
      const labels = selectedColors.map(h => COLOR_PALETTE.find(c => c.hex === h)?.label ?? h);
      parts.push(`Preferred colors: ${labels.join(', ')}`);
    }
    if (extra) parts.push(extra);
    return parts.join('. ');
  }

  // Summarize the furnishing plan that's currently on this photo (style + pieces
  // + summary) so an edit instruction can be sent as "here's the existing plan,
  // here's what to change" rather than losing all context from the prior generation.
  function buildCurrentPlanSummary(): string {
    const suggestion = photo.furnishingSuggestion;
    if (!suggestion) return '';
    const bits: string[] = [];
    if (suggestion.style) bits.push(`Style: ${suggestion.style}`);
    if (Array.isArray(suggestion.pieces) && suggestion.pieces.length > 0) {
      bits.push(`Pieces: ${suggestion.pieces.map(p => p.item).filter(Boolean).join(', ')}`);
    }
    if (suggestion.summary) bits.push(suggestion.summary);
    return bits.join('. ');
  }

  async function handleLabelRoom(rawInput: string) {
    const normalized = normalizeRoomType(rawInput);
    setLabelingBusy(true);
    try { await onLabelRoom(photo._id, normalized); }
    finally { setLabelingBusy(false); setCustomRoom(''); }
  }

  function openFurniturePicker() {
    setSelectedFurnitureIds(new Set(furnitureItems.filter(i => i.essential).map(i => i.id)));
    setPickerStyle('modern');
    setShowFurniturePicker(true);
  }

  function toggleFurnitureItem(id: string) {
    setSelectedFurnitureIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });
  }

  async function handleFurniturePick() {
    setShowFurniturePicker(false);
    if (!onTriggerStaging) return;
    // If there's a stale image result pending review, reject it so auto-accept fires
    // correctly for the new plan rather than being shadowed by the old render job.
    if (_activeJob?.resultType === 'image' && _activeJob.status === 'ready_for_review' && onRejectJob) {
      try { await onRejectJob(_activeJob._id); } catch { /* ignore — new generation takes priority */ }
    }
    setApplyBusy(true);
    setFurniturePickerBusy(true);
    autoAcceptNextPlanRef.current = true;
    const furniture = furnitureItems.filter(i => selectedFurnitureIds.has(i.id)).map(i => i.label);
    const parts: string[] = [];
    if (pickerStyle)          parts.push(`Style: ${pickerStyle}`);
    if (furniture.length > 0) parts.push(`Furniture: ${furniture.join(', ')}`);
    try { await onTriggerStaging(photo._id, buildSuggestionPrompt(parts.join('. '))); }
    finally { setApplyBusy(false); }
  }

  async function handleEnhance() {
    if (!onTriggerEnhancement) return;
    setEnhanceBusy(true);
    try { await onTriggerEnhancement(photo._id); }
    finally { setEnhanceBusy(false); }
  }

  async function handleAcceptJob() {
    if (!activeJob || !onAcceptJob) return;
    setJobBusy(true);
    try {
      await onAcceptJob(activeJob._id);
      setLastImageJobId(null);
    } finally { setJobBusy(false); }
  }

  async function handleDirectReject() {
    const jobId = activeJob?._id;
    if (!jobId) return;
    setJobBusy(true);
    try {
      if (onRejectJob) await onRejectJob(jobId);
    } finally { setJobBusy(false); }
  }

  // Used by the image-suggestion review panel: edits the SPECIFIC image currently
  // shown (the staged photo awaiting accept/reject), not the original empty room.
  // Previously this rejected the job and re-ran the full plan+restage pipeline from
  // the original photo, which is why a request like "change the bedsheet color"
  // could come back with completely different furniture — it was regenerating from
  // scratch every time, not editing what was already there.
  async function handleImageRegenRegenerate() {
    if (!imageRegenPrompt.trim() || !activeJob) return;
    const instruction = imageRegenPrompt.trim();
    const sourceJobId = activeJob._id;

    setShowImageRegenPanel(false);
    setImageRegenLoading(true);
    setJobBusy(true);
    try {
      if (onCustomEdit) {
        // Edit the actual generated image in place, scoped to just this change.
        await onCustomEdit(photo._id, instruction, sourceJobId);
        // Superseded by the new edit job above — reject so it doesn't linger
        // alongside the new one and create ambiguity about which is "active".
        try { await onRejectJob?.(sourceJobId); } catch { /* already processed */ }
      } else if (onRejectJobAndRegenerate) {
        // Fallback for callers that haven't wired up onCustomEdit yet — note this
        // regenerates the whole staging plan from the original photo rather than
        // editing the current image, so results may differ more than expected.
        const planSummary = buildCurrentPlanSummary();
        const extra = planSummary
          ? `Current plan - ${planSummary}. Changes requested: ${instruction}`
          : `Changes requested: ${instruction}`;
        await onRejectJobAndRegenerate(sourceJobId, photo._id, buildSuggestionPrompt(extra));
      } else {
        try { await onRejectJob?.(sourceJobId); } catch { /* already processed */ }
        await onTriggerStaging?.(photo._id, buildSuggestionPrompt(`Changes requested: ${instruction}`));
      }
      setImageRegenPrompt('');
    } finally {
      setJobBusy(false);
      // imageRegenLoading is cleared automatically once the new image job arrives
      // (see the effect watching toolJobs above); clear it here too as a safety net
      // in case the backend responds without ever reaching ready_for_review.
      setImageRegenLoading(false);
    }
  }

  async function handleImageEditSubmit() {
    let prompt = '';
    if (imageEditTab === 'objects' && selectedObjects.length > 0) {
      prompt = `Replace or modify: ${selectedObjects.join(', ')}. ${objectPrompt}`.trim();
    } else if (imageEditTab === 'canvas' && canvasHasDrawing) {
      prompt = `Edit the highlighted/drawn area in the image. ${canvasPrompt}`.trim();
    }
    if (!prompt) return;
    setImageEditBusy(true);
    setShowImageEdit(false);
    try {
      if (onCustomEdit) {
        await onCustomEdit(photo._id, prompt);
      } else {
        // Fallback for any caller that hasn't wired up onCustomEdit yet — note this
        // routes through whatever tool the photo's existing guidance points to, which
        // may not actually support the requested change (e.g. swapping in a new object).
        await onApplySuggestion(photo._id, buildSuggestionPrompt(prompt));
      }
      setSelectedObjects([]);
      setObjectPrompt('');
      setCanvasPrompt('');
      setCanvasHasDrawing(false);
      setFeasibility(null);
    } finally { setImageEditBusy(false); }
  }

  async function handleCheckFeasibility() {
    setFeasibility('checking');
    await new Promise(r => setTimeout(r, 900));
    setFeasibility('ready');
  }

  // ── Canvas drawing helpers ──
  function getCanvasPoint(e: React.MouseEvent | React.TouchEvent): { x: number; y: number } {
    const canvas = canvasRef.current!;
    const rect   = canvas.getBoundingClientRect();
    const sx = canvas.width  / rect.width;
    const sy = canvas.height / rect.height;
    if ('touches' in e) {
      return { x: (e.touches[0].clientX - rect.left) * sx, y: (e.touches[0].clientY - rect.top) * sy };
    }
    const me = e as React.MouseEvent;
    return { x: (me.clientX - rect.left) * sx, y: (me.clientY - rect.top) * sy };
  }

  function paintLine(from: { x: number; y: number }, to: { x: number; y: number }) {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255, 215, 30, 0.52)';
    ctx.lineWidth   = 32;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x,   to.y);
    ctx.stroke();
    setCanvasHasDrawing(true);
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setCanvasHasDrawing(false);
  }

  function onCanvasDown(e: React.MouseEvent<HTMLCanvasElement>) {
    isDrawingRef.current  = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current  = pt;
    paintLine(pt, pt);
  }
  function onCanvasMove(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const pt = getCanvasPoint(e);
    if (lastPointRef.current) paintLine(lastPointRef.current, pt);
    lastPointRef.current = pt;
  }
  function onCanvasUp() { isDrawingRef.current = false; lastPointRef.current = null; }

  function onCanvasTouchStart(e: React.TouchEvent<HTMLCanvasElement>) {
    e.preventDefault();
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    paintLine(pt, pt);
  }
  function onCanvasTouchMove(e: React.TouchEvent<HTMLCanvasElement>) {
    e.preventDefault();
    if (!isDrawingRef.current) return;
    const pt = getCanvasPoint(e);
    if (lastPointRef.current) paintLine(lastPointRef.current, pt);
    lastPointRef.current = pt;
  }
  function onCanvasTouchEnd() { isDrawingRef.current = false; lastPointRef.current = null; }

  // ─────────────────────────────────────────────────────────
  //  RENDER
  // ─────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-3">

      {/* ════════════════════ Main image area ════════════════════ */}
      <div
        ref={imageContainerRef}
        className="relative rounded-2xl overflow-hidden bg-black"
        style={{
          aspectRatio: '16/9',
          // Backdrop = last frame that actually finished loading, so switching
          // between the slider/plain views (which remount) or waiting on a slow
          // image fetch never shows a blank black void — the previous image stays
          // visible underneath until the new one is ready.
          ...(lastGoodSrc ? { backgroundImage: `url(${lastGoodSrc})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}),
        }}
      >

        {/* ── Image, persistent original/generated toggle view, or before/after slider ── */}
        {jobHasImage && activeJob?.sourceUrl && activeJob?.resultUrl ? (() => {
          const sliderBeforeUrl = resolvePhotoUrl(activeJob.sourceUrl);
          const sliderAfterUrl = resolvePhotoUrl(activeJob.resultUrl);
          return (
            <BeforeAfterSlider
              beforeUrl={sliderBeforeUrl}
              afterUrl={sliderAfterUrl}
              beforeLabel="Original"
              afterLabel="AI staged"
              className="absolute inset-0 cursor-col-resize select-none"
              viewMode={imageViewMode}
              onManualDrag={() => setImageViewMode('slider')}
              onBeforeLoad={() => setLastGoodSrc(sliderBeforeUrl)}
              onAfterLoad={() => setLastGoodSrc(sliderAfterUrl)}
            />
          );
        })() : (
          <Image
            src={mainImageSrc}
            alt={photo.originalName}
            fill unoptimized priority
            className={`object-cover transition-opacity ${isPending || jobRunning || furniturePickerBusy ? 'opacity-60' : 'opacity-100'}`}
            onLoad={() => setLastGoodSrc(mainImageSrc)}
          />
        )}

        {/* ── Main image still downloading (post-accept swap, or Original/Generated
              toggle) — the backdrop behind this is the previous frame, which on its
              own can read as "still blurry" with no indication anything is happening.
              This makes clear a fresh (often multi-MB) image is actively loading. ── */}
        {mainImageLoading && !isPending && !jobRunning && !showImageEdit && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35">
            <span className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
              Loading image…
            </span>
          </div>
        )}

        {/* ── Persistent "Switch to Original / Switch to Generated" — shown any time this
              photo has an accepted edit on record (photo.originalUrl exists), even long
              after the review job itself is gone. Lets the seller re-compare at any time. ── */}
        {!jobHasImage && !needsAttention && !isPending && !jobRunning && !showImageEdit && (photo.acceptedFixes?.length ?? 0) > 0 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-full bg-black/55 border border-white/20 p-1 backdrop-blur-sm shadow-lg">
            <button
              onClick={() => setAcceptedViewMode('original')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all
                ${acceptedViewMode === 'original' ? 'bg-white text-black' : 'text-white/75 hover:bg-white/15'}`}
            >
              Switch to Original
            </button>
            <button
              onClick={() => setAcceptedViewMode('generated')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all
                ${acceptedViewMode === 'generated' ? 'bg-white text-black' : 'text-white/75 hover:bg-white/15'}`}
            >
              Switch to Generated
            </button>
          </div>
        )}

        {/* ── "AI generated" badge — only when photo bytes are actually AI-replaced (acceptedFixes is non-empty) ── */}
        {!jobHasImage && !needsAttention && !isPending && !jobRunning && (photo.acceptedFixes?.length ?? 0) > 0 && acceptedViewMode === 'generated' && (
          <div className="absolute bottom-4 right-4 z-10 pointer-events-none">
            <span className="rounded-full bg-analysis/90 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-sm shadow-md">
              AI generated
            </span>
          </div>
        )}

        {/* Canvas overlay — only shown when imageEditTab === 'canvas' and showImageEdit */}
        {showImageEdit && imageEditTab === 'canvas' && (
          <canvas
            ref={canvasRef}
            className="absolute inset-0 z-30"
            style={{ cursor: 'crosshair', touchAction: 'none' }}
            onMouseDown={onCanvasDown}
            onMouseMove={onCanvasMove}
            onMouseUp={onCanvasUp}
            onMouseLeave={onCanvasUp}
            onTouchStart={onCanvasTouchStart}
            onTouchMove={onCanvasTouchMove}
            onTouchEnd={onCanvasTouchEnd}
          />
        )}

        {/* ── Analyzing spinner ── */}
        {isPending && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30 z-10">
            <div className="flex flex-col items-center gap-2">
              <span className="h-8 w-8 rounded-full border-[3px] border-white border-t-transparent animate-spin" />
              <span className="text-xs text-white font-semibold">Analyzing…</span>
            </div>
          </div>
        )}

        {/* ── Job running overlay ── */}
        {(jobRunning || furniturePickerBusy) && !isPending && !jobHasImage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-analysis/90 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-sm animate-pulse">
              <span className="h-2 w-2 rounded-full border-2 border-white border-t-transparent animate-spin" />
              {activeJob?.status === 'queued' ? 'AI queued…' : 'AI generating…'}
            </span>
          </div>
        )}

        {/* ── Image regenerate loading overlay — shown in the gap between rejecting the
              old image job and the new one arriving (covers the moment jobRunning can't) ── */}
        {imageRegenLoading && !jobRunning && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3"
            style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
          >
            <span className="h-9 w-9 rounded-full border-[3px] border-white border-t-transparent animate-spin" />
            <p className="text-sm font-semibold text-white">AI generating…</p>
            <p className="text-[11px] text-white/55">Creating a new furniture suggestion for you</p>
          </div>
        )}

        {/* ── Needs attention badge ── */}
        {needsAttention && !isPending && !jobRunning && (
          <div className="absolute top-4 left-4 z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gate px-3 py-1.5 text-xs font-bold text-white shadow-lg animate-pulse">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              Needs attention
            </span>
          </div>
        )}

        {/* ── Room type tag + quality flag (stacked) ── */}
        {hasRoomType && !needsAttention && !jobRunning && !jobHasImage && (
          <div className="absolute top-4 left-4 z-10 flex flex-col items-start gap-1.5 max-w-[78%]">
            <span className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
              {photo.analysis.roomType}
            </span>
            {hasQualityFlag && !isPending && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/85 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm shadow-sm">
                {photo.analysis?.suitable === false
                  ? `Quality flag: ${photo.analysis?.issues?.[0] || 'needs review'} — try Enhance below`
                  : 'Empty room — try Furniture below'}
              </span>
            )}
          </div>
        )}

        {/* ── Photo counter + top-right action buttons ── */}
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          {/* Enhance + Furniture buttons beside Edit Image */}
          {hasRoomType && !needsAttention && !jobRunning && !jobHasImage && !isPending && !showImageEdit && !furniturePickerBusy && (
            <>
              <button
                onClick={() => void handleEnhance()}
                disabled={enhanceBusy || applyBusy || imageEditBusy}
                className="flex items-center gap-1 rounded-full bg-black/60 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 backdrop-blur-sm transition-all shadow-md disabled:opacity-50"
              >
                {enhanceBusy
                  ? <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  : <><Sparkles className="h-3 w-3" /> Enhance</>}
              </button>
              <button
                onClick={() => openFurniturePicker()}
                disabled={applyBusy || enhanceBusy || imageEditBusy}
                className="flex items-center gap-1 rounded-full bg-black/60 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 backdrop-blur-sm transition-all shadow-md disabled:opacity-50"
              >
                {applyBusy
                  ? <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  : <><Sofa className="h-3 w-3" /> Furniture</>}
              </button>
            </>
          )}
          {/* TOP-RIGHT EDIT IMAGE BUTTON — always visible when analyzed, no active job */}
          {hasRoomType && !needsAttention && !jobRunning && !isPending && !showImageEdit && (!furniturePickerBusy || jobHasImage) && (
            <button
              onClick={() => {
                setShowImageEdit(true);
                setImageEditTab('objects');
                setFeasibility(null);
                setSelectedObjects([]);
                setObjectPrompt('');
              }}
              className="flex items-center gap-1 rounded-full bg-black/60 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 backdrop-blur-sm transition-all shadow-md"
              title="Edit image — select objects or draw"
            >
              <Pencil className="h-3 w-3" />
              Edit Image
            </button>
          )}
          <span className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
            {clampedIndex + 1} / {photos.length}
          </span>
        </div>

        {/* ════════ BOTTOM OVERLAYS ════════ */}

        {/* 1 · Room labelling */}
        {needsAttention && !isPending && !jobRunning && (
          <div className="absolute bottom-0 left-0 right-0 z-10 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-5 pt-12 pb-5">
            <p className="text-[11px] font-semibold text-white/60 uppercase tracking-widest mb-2">What room is this?</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {ROOM_TYPES.map(room => (
                <button
                  key={room}
                  disabled={labelingBusy}
                  onClick={() => void handleLabelRoom(room)}
                  className="rounded-full border border-white/30 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25 backdrop-blur-sm transition-all disabled:opacity-40"
                >
                  {room}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={customRoom}
                onChange={e => setCustomRoom(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && customRoom.trim()) void handleLabelRoom(customRoom.trim()); }}
                placeholder="Or type a room name…"
                className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 backdrop-blur-sm focus:outline-none focus:border-white/50"
              />
              {customRoom.trim() && (
                <button
                  onClick={() => void handleLabelRoom(customRoom.trim())}
                  disabled={labelingBusy}
                  className="rounded-xl bg-analysis px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
                >
                  {labelingBusy ? <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin inline-block" /> : 'Set'}
                </button>
              )}
            </div>
          </div>
        )}


        {/* 4 · Switch full-view toggle removed — accept/reject bar is sufficient */}

        {/* 4b · Image job accept/reject/edit — bottom action bar (single row, no duplicates) */}
        {jobHasImage && !showImageRegenPanel && (
          <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/90 via-black/40 to-transparent px-5 pt-10 pb-5 flex justify-center">
            <div className="flex gap-3">
              <button
                disabled={jobBusy}
                onClick={() => void handleDirectReject()}
                className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/60 px-4 py-2.5 text-xs font-bold text-white hover:bg-black/80 backdrop-blur-sm transition-all disabled:opacity-40 shadow-lg"
              >
                <X className="h-3.5 w-3.5" /> Reject
              </button>
              <button
                disabled={jobBusy}
                onClick={() => { setImageRegenPrompt(''); setShowImageRegenPanel(true); }}
                className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/60 px-4 py-2.5 text-xs font-bold text-white hover:bg-black/80 backdrop-blur-sm transition-all disabled:opacity-40 shadow-lg"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                disabled={jobBusy}
                onClick={() => void handleAcceptJob()}
                className="flex items-center gap-1.5 rounded-full bg-approved px-5 py-2.5 text-xs font-bold text-white hover:bg-approved/85 transition-all disabled:opacity-50 shadow-lg"
              >
                {jobBusy
                  ? <span className="h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  : <><Check className="h-3.5 w-3.5" /> Accept</>}
              </button>
            </div>
          </div>
        )}

        {/* 4b · Image Edit/Regenerate prompt panel — slides up in place of the buttons above */}
        {jobHasImage && showImageRegenPanel && (
          <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/98 via-black/90 to-transparent px-5 pt-12 pb-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-white">Edit This Suggestion</p>
              <button onClick={() => setShowImageRegenPanel(false)} className="text-white/50 hover:text-white transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-white mb-1">What would you like to change?</p>
            <p className="text-[10px] text-white/50 mb-2">
              Describe your instructions and we&apos;ll regenerate a new full furniture suggestion.
            </p>
            <textarea
              value={imageRegenPrompt}
              onChange={e => setImageRegenPrompt(e.target.value)}
              autoFocus
              placeholder="e.g. Use a warmer color palette, swap the sofa for an L-shape, add more lighting…"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/35 backdrop-blur-sm focus:outline-none focus:border-white/50 resize-none h-16"
            />
            <div className="flex items-center gap-3 mt-2.5">
              <button
                onClick={() => setShowImageRegenPanel(false)}
                className="text-xs text-white/55 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={!imageRegenPrompt.trim() || jobBusy}
                onClick={() => void handleImageRegenRegenerate()}
                className="flex items-center gap-1.5 rounded-xl bg-analysis px-4 py-2 text-xs font-semibold text-white hover:bg-analysis/85 disabled:opacity-40 transition-all"
              >
                {jobBusy
                  ? <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  : <><RefreshCw className="h-3 w-3" /> Regenerate</>}
              </button>
            </div>
          </div>
        )}


        {/* 6 · IMAGE EDIT PANEL (object selection + canvas) — overlay on image */}
        {showImageEdit && !needsAttention && !jobRunning && (
          <div
            className="absolute inset-0 z-40 flex flex-col"
            style={{ background: imageEditTab === 'canvas' ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.72)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <p className="text-sm font-bold text-white">Edit Image</p>
              <button
                onClick={() => { setShowImageEdit(false); setFeasibility(null); }}
                className="h-7 w-7 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/25 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 px-4 pb-2">
              <button
                onClick={() => setImageEditTab('objects')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all
                  ${imageEditTab === 'objects' ? 'bg-white text-black' : 'bg-white/15 text-white hover:bg-white/25'}`}
              >
                <List className="h-3 w-3" /> Select Objects
              </button>
              <button
                onClick={() => setImageEditTab('canvas')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all
                  ${imageEditTab === 'canvas' ? 'bg-white text-black' : 'bg-white/15 text-white hover:bg-white/25'}`}
              >
                <Brush className="h-3 w-3" /> Draw to Select
              </button>
            </div>

            {/* Objects tab */}
            {imageEditTab === 'objects' && (
              <div className="flex-1 overflow-y-auto px-4 pb-2">
                <p className="text-[10px] text-white/50 mb-2">Tap items you want to change</p>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {detectedObjects.map(obj => {
                    const selected = selectedObjects.includes(obj);
                    return (
                      <button
                        key={obj}
                        onClick={() => {
                          setSelectedObjects(prev =>
                            prev.includes(obj) ? prev.filter(o => o !== obj) : [...prev, obj]
                          );
                          setFeasibility(null);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-all
                          ${selected
                            ? 'border-yellow-400/80 bg-yellow-400/25 text-yellow-200'
                            : 'border-white/25 bg-white/10 text-white/80 hover:bg-white/20'}`}
                      >
                        {obj}
                        {selected && <span className="ml-1 text-yellow-300">✓</span>}
                      </button>
                    );
                  })}
                </div>

                {selectedObjects.length > 0 && (
                  <>
                    <textarea
                      value={objectPrompt}
                      onChange={e => { setObjectPrompt(e.target.value); setFeasibility(null); }}
                      placeholder={`What should replace ${selectedObjects.length === 1 ? selectedObjects[0] : 'these items'}? (e.g. modern marble countertop, white L-shaped sofa)`}
                      className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/50 resize-none h-14"
                    />
                    <div className="flex items-center gap-2 mt-2">
                      {feasibility === null && (
                        <button
                          disabled={!objectPrompt.trim()}
                          onClick={() => void handleCheckFeasibility()}
                          className="flex-1 rounded-xl bg-analysis px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 hover:bg-analysis/85 transition-all"
                        >
                          Check &amp; Generate
                        </button>
                      )}
                      {feasibility === 'checking' && (
                        <div className="flex-1 rounded-xl bg-analysis/40 px-3 py-2 text-xs text-white/70 flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                          Checking feasibility…
                        </div>
                      )}
                      {feasibility === 'ready' && (
                        <div className="flex-1 flex flex-col gap-1.5">
                          <div className="rounded-xl bg-approved/25 border border-approved/40 px-3 py-1.5 text-xs text-approved font-medium">
                            ✓ This edit looks feasible — we'll generate a preview
                          </div>
                          <button
                            disabled={imageEditBusy}
                            onClick={() => void handleImageEditSubmit()}
                            className="rounded-xl bg-analysis px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 hover:bg-analysis/85 transition-all"
                          >
                            {imageEditBusy
                              ? <span className="flex items-center justify-center gap-2"><span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />Generating…</span>
                              : 'Generate Edit →'}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Canvas tab */}
            {imageEditTab === 'canvas' && (
              <div className="flex-1 flex flex-col px-4 pb-2 pointer-events-none">
                <p className="text-[10px] text-white/70 mb-1 pointer-events-auto">
                  Draw on the image to highlight what you want to change
                </p>
                <div className="flex items-center gap-2 mb-2 pointer-events-auto">
                  {canvasHasDrawing && (
                    <button
                      onClick={clearCanvas}
                      className="rounded-full border border-white/30 bg-white/10 px-2.5 py-1 text-[10px] text-white hover:bg-white/20 transition-all"
                    >
                      Clear drawing
                    </button>
                  )}
                  <span className="text-[10px] text-white/40 italic">Yellow brush active</span>
                </div>
                {/* Bottom prompt for canvas — pointer-events-auto to intercept */}
                <div className="mt-auto pointer-events-auto">
                  <textarea
                    value={canvasPrompt}
                    onChange={e => { setCanvasPrompt(e.target.value); setFeasibility(null); }}
                    placeholder="Describe what you'd like to change in the highlighted area…"
                    className="w-full rounded-xl border border-white/20 bg-black/60 px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/50 resize-none h-12 backdrop-blur-sm"
                  />
                  <div className="flex gap-2 mt-2">
                    {feasibility === null && (
                      <button
                        disabled={!canvasHasDrawing || !canvasPrompt.trim()}
                        onClick={() => void handleCheckFeasibility()}
                        className="flex-1 rounded-xl bg-analysis px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 hover:bg-analysis/85 transition-all"
                      >
                        Check &amp; Generate
                      </button>
                    )}
                    {feasibility === 'checking' && (
                      <div className="flex-1 rounded-xl bg-analysis/40 px-3 py-2 text-xs text-white/70 flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                        Checking feasibility…
                      </div>
                    )}
                    {feasibility === 'ready' && (
                      <button
                        disabled={imageEditBusy}
                        onClick={() => void handleImageEditSubmit()}
                        className="flex-1 rounded-xl bg-approved px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 hover:bg-approved/85 transition-all"
                      >
                        {imageEditBusy ? '…' : '✓ Generate Edit'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Prev / Next navigation ── */}
        {clampedIndex > 0 && (
          <button
            onClick={e => { e.stopPropagation(); prev(); }}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 h-10 w-10 flex items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors backdrop-blur-sm"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {clampedIndex < photos.length - 1 && (
          <button
            onClick={e => { e.stopPropagation(); next(); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 h-10 w-10 flex items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors backdrop-blur-sm"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {/* Click to open full carousel */}
        {!needsAttention && !isPending && !jobHasImage && !jobRunning && !applyBusy && !showImageEdit && (
          <button
            onClick={() => onSelectPhoto(photo._id)}
            className="absolute inset-0 cursor-zoom-in z-0"
            aria-label="View full screen"
          />
        )}

        {/* ── Furniture picker — left-side vertical strip ── */}
        <div
          className="absolute left-0 inset-y-0 z-30 w-44 flex flex-col bg-black/90 backdrop-blur-md pointer-events-none"
          style={{
            transform: showFurniturePicker ? 'translateX(0)' : 'translateX(-100%)',
            transition: 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
            pointerEvents: showFurniturePicker ? 'auto' : 'none',
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2.5 shrink-0 border-b border-white/10">
            <p className="text-[9px] font-bold text-white/50 uppercase tracking-widest">
              {pickerRoom}
            </p>
            <button
              onClick={() => setShowFurniturePicker(false)}
              className="h-5 w-5 flex items-center justify-center rounded-full hover:bg-white/15 text-white/40 hover:text-white transition-colors"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          {/* Scrollable items list */}
          <div className="flex-1 overflow-y-auto py-1" style={{ scrollbarWidth: 'none' }}>
            {furnitureItems.map(item => {
              const sel = selectedFurnitureIds.has(item.id);
              const IconComp = item.iconType === 'lucide' ? FURNITURE_ICONS[item.icon] : null;
              return (
                <button
                  key={item.id}
                  onClick={() => toggleFurnitureItem(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left transition-all border-l-2
                    ${sel ? 'border-l-analysis bg-analysis/20' : 'border-l-transparent hover:bg-white/10'}`}
                >
                  <span className="shrink-0 w-4 flex items-center justify-center">
                    {item.iconType === 'emoji'
                      ? <span className="text-sm leading-none">{item.icon}</span>
                      : IconComp
                        ? <IconComp className={`h-3.5 w-3.5 ${sel ? 'text-analysis' : 'text-white/45'}`} />
                        : null}
                  </span>
                  <span className={`flex-1 text-[11px] leading-tight truncate
                    ${sel ? 'text-white font-semibold' : 'text-white/60 font-medium'}`}>
                    {item.label}
                  </span>
                  {sel && <Check className="h-3 w-3 shrink-0 text-analysis" />}
                </button>
              );
            })}
          </div>

          {/* Style chips */}
          <div className="shrink-0 border-t border-white/10 px-3 py-2">
            <p className="text-[8px] font-bold text-white/35 uppercase tracking-widest mb-1.5">Style</p>
            <div className="flex flex-wrap gap-1">
              {STAGING_STYLES.map(s => (
                <button
                  key={s.id}
                  onClick={() => setPickerStyle(s.id)}
                  className={`rounded-full px-2 py-0.5 text-[9px] font-semibold transition-all
                    ${pickerStyle === s.id
                      ? 'bg-white text-black'
                      : 'bg-white/15 text-white/60 hover:bg-white/25'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Generate button */}
          <div className="shrink-0 px-2.5 pb-3 pt-1">
            <button
              onClick={() => void handleFurniturePick()}
              disabled={applyBusy || selectedFurnitureIds.size === 0}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-analysis px-3 py-2 text-xs font-semibold text-white hover:bg-analysis/85 disabled:opacity-40 transition-all"
            >
              {applyBusy
                ? <span className="h-3 w-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                : <><Wand2 className="h-3.5 w-3.5" /> Generate ({selectedFurnitureIds.size})</>}
            </button>
          </div>
        </div>
      </div>

      {/* ── Thumbnail strip ── */}
      <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        {photos.map((p, i) => {
          const thumbNeedsAttention =
            p.status === 'analyzed' &&
            (!p.analysis?.roomType || p.analysis?.emptyRoom || p.analysis?.suitable === false);
          const thumbJob      = toolJobs?.find(j => j.sourceUrl === p.url);
          const thumbJobReady = thumbJob?.status === 'ready_for_review';
          return (
            <button
              key={p._id}
              onClick={() => setSelectedPhotoId(p._id)}
              style={{
                width: 72, height: 52,
                borderColor: i === clampedIndex ? 'var(--color-analysis, #0E7C7B)' : 'transparent',
                opacity: i === clampedIndex ? 1 : 0.55,
              }}
              className="relative shrink-0 rounded-lg overflow-hidden border-2 transition-all hover:opacity-80"
            >
              <Image src={resolvePhotoUrl(p.url, p.imageUpdatedAt || p.updatedAt)} alt="" fill unoptimized className="object-cover" />
              {p.status === 'pending' && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                </div>
              )}
              {thumbJobReady && (
                <div className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-approved" />
              )}
              {thumbNeedsAttention && !thumbJobReady && (
                <div className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-gate animate-pulse" />
              )}
            </button>
          );
        })}
      </div>

      {/* ════════════════════════════════════════
          YOUR THEME — color palette (below thumbnails)
          ════════════════════════════════════════ */}
      {hasRoomType && !needsAttention && !jobHasImage && (
        <div className="rounded-2xl border border-hairline bg-surface p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm font-bold text-ink">Your Theme</p>
              <p className="text-xs text-ink/45 mt-0.5">
                Pick up to 3 colors · AI uses these for every suggestion
              </p>
            </div>
            {selectedColors.length > 0 && (
              <button
                onClick={() => setSelectedColors([])}
                className="text-[10px] text-ink/40 hover:text-ink transition-colors"
              >
                Clear
              </button>
            )}
          </div>

          {/* Selected swatches preview */}
          {selectedColors.length > 0 && (
            <div className="flex items-center gap-2 mb-3 p-2 rounded-xl bg-analysis-soft">
              <span className="text-[10px] text-analysis font-semibold">Active:</span>
              {selectedColors.map(h => {
                const c = COLOR_PALETTE.find(x => x.hex === h);
                return (
                  <span key={h} className="flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-ink/80 shadow-sm">
                    <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ backgroundColor: h }} />
                    {c?.label ?? h}
                  </span>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {COLOR_PALETTE.map(c => {
              const selected = selectedColors.includes(c.hex);
              return (
                <button
                  key={c.hex}
                  onClick={() => toggleColor(c.hex)}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all
                    ${selected
                      ? 'border-analysis bg-analysis-soft text-analysis shadow-sm scale-105'
                      : 'border-hairline text-ink/60 hover:border-analysis/40 hover:scale-105'}`}
                >
                  <span className="h-3 w-3 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: c.hex }} />
                  {c.label}
                  {selected && <span className="text-[9px] font-bold text-analysis">✓</span>}
                </button>
              );
            })}
          </div>

          {/* Custom hex input */}
          <div className="mt-3 flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-hairline bg-paper px-3 py-2 flex-1">
              <span className="text-[10px] text-ink/40 font-mono">#</span>
              <input
                value={customColor}
                onChange={e => setCustomColor(e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6))}
                onKeyDown={e => {
                  if (e.key === 'Enter' && customColor.length === 6) {
                    toggleColor(`#${customColor}`);
                    setCustomColor('');
                  }
                }}
                placeholder="custom hex"
                maxLength={6}
                className="flex-1 bg-transparent text-xs font-mono text-ink focus:outline-none placeholder:text-ink/30"
              />
              {customColor.length > 0 && (
                <span
                  className="h-4 w-4 rounded-full border border-black/10 shrink-0"
                  style={{ backgroundColor: customColor.length === 6 ? `#${customColor}` : 'transparent' }}
                />
              )}
            </div>
            {customColor.length === 6 && (
              <button
                onClick={() => { toggleColor(`#${customColor}`); setCustomColor(''); }}
                className="rounded-xl bg-analysis px-3 py-2 text-xs font-semibold text-white hover:bg-analysis/85 transition-all"
              >
                Add
              </button>
            )}
          </div>
        </div>
      )}
    </div>

  );
}
