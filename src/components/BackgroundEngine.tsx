import React, { useEffect, useRef, useState } from 'react';
import { BackgroundSettings, BuiltinBgId } from '../types';
import { getMediaItem } from '../utils/indexedDb';
import { validateSafeImageUrl } from '../utils/moderation';

export const BUILTIN_BACKGROUNDS: { id: BuiltinBgId; label: string; category: string }[] = [
  { id: 'starry-night', label: 'Starry Night', category: 'Animated' },
  { id: 'rainy-window', label: 'Rainy Window', category: 'Animated' },
  { id: 'snowfall', label: 'Snowfall', category: 'Animated' },
  { id: 'cherry-blossom', label: 'Cherry Blossom', category: 'Animated' },
  { id: 'cozy-cafe', label: 'Cozy Café', category: 'Animated' },
  { id: 'northern-lights', label: 'Northern Lights', category: 'Animated' },
  { id: 'sunset-city', label: 'Sunset City Skyline', category: 'Illustrated' },
  { id: 'forest-mist', label: 'Forest Mist', category: 'Illustrated' },
  { id: 'ocean-waves', label: 'Ocean Waves', category: 'Illustrated' },
  { id: 'desert-dunes', label: 'Desert Dunes', category: 'Illustrated' },
  { id: 'library-study', label: 'Library Study', category: 'Illustrated' },
  { id: 'lofi-dusk', label: 'Lo-fi Purple Dusk', category: 'Gradient' },
  { id: 'minimal-pastel', label: 'Minimal Pastel', category: 'Gradient' },
  { id: 'dawn-horizon', label: 'Dawn Horizon', category: 'Gradient' },
];

interface BackgroundEngineProps {
  settings: BackgroundSettings;
  isDndActive: boolean;
  reducedMotion: boolean;
  isOnline: boolean;
}

export const BackgroundEngine: React.FC<BackgroundEngineProps> = ({
  settings,
  isDndActive,
  reducedMotion,
  isOnline,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | null>(null);
  const [externalFailed, setExternalFailed] = useState(false);

  // Load uploaded image or video from IndexedDB
  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    if (
      (settings.type === 'uploaded-image' || settings.type === 'uploaded-video') &&
      settings.uploadedMediaId
    ) {
      getMediaItem(settings.uploadedMediaId)
        .then((item) => {
          if (cancelled || !item) return;
          objectUrl = URL.createObjectURL(item.blob);
          setMediaUrl(objectUrl);
          setMediaKind(item.kind === 'video' ? 'video' : 'image');
        })
        .catch(() => {
          setMediaUrl(null);
        });
    } else {
      setMediaUrl(null);
      setMediaKind(null);
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [settings.type, settings.uploadedMediaId]);

  useEffect(() => {
    setExternalFailed(false);
  }, [settings.imageUrl, settings.type, isOnline]);

  // Animated Canvas backgrounds + optional subtle floating particles
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const animTypes: BuiltinBgId[] = [
      'starry-night',
      'rainy-window',
      'snowfall',
      'cherry-blossom',
      'cozy-cafe',
      'northern-lights',
    ];
    const isAnimatedBuiltin = settings.type === 'builtin' && animTypes.includes(settings.builtinId);
    const shouldAnimate = (isAnimatedBuiltin || settings.particlesEnabled) && !reducedMotion;

    if (!shouldAnimate && !isAnimatedBuiltin) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      phase: number;
    }

    const count = isAnimatedBuiltin ? 85 : 28;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.6,
      vy: 0.4 + Math.random() * 1.4,
      size: 1 + Math.random() * 3,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    }));

    let t = 0;
    const draw = () => {
      t += 0.015;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (settings.type === 'builtin' && settings.builtinId === 'northern-lights') {
        const g1 = ctx.createLinearGradient(0, 0, w, h * 0.7);
        g1.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
        g1.addColorStop(0.5, 'rgba(56, 189, 248, 0.18)');
        g1.addColorStop(1, 'rgba(168, 85, 247, 0.2)');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.45);
        for (let x = 0; x <= w; x += 40) {
          const y = h * 0.28 + Math.sin(x * 0.004 + t) * 55 + Math.cos(x * 0.008 - t * 0.7) * 30;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
      }

      for (const p of particles) {
        if (!reducedMotion) {
          if (settings.type === 'builtin' && settings.builtinId === 'rainy-window') {
            p.x += -0.4;
            p.y += 7 + p.size * 2;
          } else if (settings.type === 'builtin' && settings.builtinId === 'starry-night') {
            p.phase += 0.03;
          } else if (settings.type === 'builtin' && settings.builtinId === 'cozy-cafe') {
            p.x += Math.sin(t + p.phase) * 0.25;
            p.y -= 0.35;
          } else if (settings.type === 'builtin' && settings.builtinId === 'cherry-blossom') {
            p.x += 0.7 + Math.sin(t + p.phase) * 0.5;
            p.y += 1.1;
          } else if (settings.type === 'builtin' && settings.builtinId === 'snowfall') {
            p.x += Math.sin(t + p.phase) * 0.4;
            p.y += 0.8 + p.size * 0.25;
          } else {
            p.x += p.vx;
            p.y -= 0.25;
          }
          if (p.y > h + 10) { p.y = -10; p.x = Math.random() * w; }
          if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
          if (p.x > w + 10) p.x = -10;
          if (p.x < -10) p.x = w + 10;
        }

        if (settings.type === 'builtin' && settings.builtinId === 'rainy-window') {
          ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha * 0.5})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 2, p.y + 16);
          ctx.stroke();
        } else if (settings.type === 'builtin' && settings.builtinId === 'cherry-blossom') {
          ctx.fillStyle = `rgba(251, 182, 206, ${p.alpha})`;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 2.1, p.size * 1.1, t + p.phase, 0, Math.PI * 2);
          ctx.fill();
        } else if (settings.type === 'builtin' && settings.builtinId === 'starry-night') {
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(p.phase));
          ctx.fillStyle = `rgba(248, 250, 252, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else if (settings.type === 'builtin' && settings.builtinId === 'cozy-cafe') {
          ctx.fillStyle = `rgba(253, 224, 71, ${p.alpha * 0.35})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * 0.45})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [settings.type, settings.builtinId, settings.particlesEnabled, reducedMotion]);

  const safeExternalUrl =
    settings.type === 'image-url' && isOnline && !externalFailed
      ? validateSafeImageUrl(settings.imageUrl)
      : null;

  const getBaseGradient = (): string => {
    if (settings.type === 'solid') return settings.solidColor;
    if (settings.type === 'gradient') {
      const [c1, c2, c3] = settings.gradientColors;
      return settings.gradientUseThree
        ? `linear-gradient(${settings.gradientAngle}deg, ${c1}, ${c2}, ${c3})`
        : `linear-gradient(${settings.gradientAngle}deg, ${c1}, ${c2})`;
    }
    switch (settings.builtinId) {
      case 'sunset-city':
        return 'linear-gradient(180deg, #1e1b4b 0%, #7c2d12 48%, #f97316 82%, #fbbf24 100%)';
      case 'starry-night':
        return 'radial-gradient(ellipse at top, #1e293b 0%, #090d1f 65%, #030712 100%)';
      case 'rainy-window':
        return 'linear-gradient(160deg, #0f172a 0%, #1e293b 50%, #0c4a6e 100%)';
      case 'cozy-cafe':
        return 'linear-gradient(145deg, #291b14 0%, #452719 52%, #1c110c 100%)';
      case 'forest-mist':
        return 'linear-gradient(180deg, #064e3b 0%, #065f46 40%, #022c22 100%)';
      case 'ocean-waves':
        return 'linear-gradient(180deg, #0c4a6e 0%, #0369a1 50%, #082f49 100%)';
      case 'lofi-dusk':
        return 'linear-gradient(135deg, #311042 0%, #581c87 45%, #be185d 100%)';
      case 'snowfall':
        return 'linear-gradient(180deg, #1e293b 0%, #334155 55%, #0f172a 100%)';
      case 'cherry-blossom':
        return 'linear-gradient(160deg, #4c0519 0%, #831843 52%, #1e1b4b 100%)';
      case 'northern-lights':
        return 'linear-gradient(180deg, #020617 0%, #0f172a 60%, #064e3b 100%)';
      case 'desert-dunes':
        return 'linear-gradient(180deg, #1e1b4b 0%, #b45309 55%, #f59e0b 100%)';
      case 'minimal-pastel':
        return 'linear-gradient(135deg, #e0e7ff 0%, #fce7f3 50%, #dcfce7 100%)';
      case 'library-study':
        return 'linear-gradient(180deg, #1c1917 0%, #292524 55%, #44403c 100%)';
      case 'dawn-horizon':
        return 'linear-gradient(160deg, #0f172a 0%, #3b0764 42%, #f43f5e 78%, #fde68a 100%)';
      default:
        return '#0f172a';
    }
  };

  const fitClass =
    settings.fit === 'contain'
      ? 'object-contain'
      : settings.fit === 'center'
        ? 'object-none'
        : 'object-cover';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden select-none pointer-events-none"
    >
      {/* Base gradient / solid layer */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: getBaseGradient(),
          filter: `blur(${settings.blur}px) brightness(${settings.brightness}%)`,
          transform: settings.blur > 0 ? 'scale(1.05)' : 'scale(1)',
        }}
      />

      {/* Coded SVG landscape scenes */}
      {settings.type === 'builtin' && settings.builtinId === 'sunset-city' && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full opacity-90">
          <circle cx="1050" cy="460" r="130" fill="#fde047" opacity="0.75" />
          <path d="M0 900V680h80v-90h65v110h55V560h90v150h40V600h85v120h75V500h110v210h60V610h95v105h75V540h100v170h65V630h90v90h75V570h110v160h70V650h100v250z" fill="#0f172a" opacity="0.88" />
          <path d="M0 900V740h110v-50h90v80h120V690h110v90h140v-70h130v80h150v-90h120v100h160v-60h150v70h160v160z" fill="#020617" />
        </svg>
      )}

      {settings.type === 'builtin' && settings.builtinId === 'forest-mist' && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <path d="M0 640 Q360 540 720 620 T1440 590 L1440 900 L0 900 Z" fill="#064e3b" opacity="0.5" />
          <path d="M0 720 Q420 620 840 700 T1440 670 L1440 900 L0 900 Z" fill="#022c22" opacity="0.85" />
          <path d="M80 780l40-120 40 120zM210 790l55-160 55 160zM460 800l45-140 45 140zM920 790l60-170 60 170zM1180 780l50-150 50 150z" fill="#021f18" />
        </svg>
      )}

      {settings.type === 'builtin' && settings.builtinId === 'ocean-waves' && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <circle cx="320" cy="240" r="70" fill="#bae6fd" opacity="0.22" />
          <path d="M0 620 C240 560 480 680 720 620 C960 560 1200 680 1440 620 L1440 900 L0 900 Z" fill="#0284c7" opacity="0.35" />
          <path d="M0 710 C280 650 540 770 820 710 C1100 650 1280 760 1440 710 L1440 900 L0 900 Z" fill="#075985" opacity="0.65" />
          <path d="M0 790 C320 740 620 840 960 790 C1200 755 1340 820 1440 790 L1440 900 L0 900 Z" fill="#082f49" />
        </svg>
      )}

      {settings.type === 'builtin' && settings.builtinId === 'desert-dunes' && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <circle cx="1100" cy="260" r="85" fill="#fef08a" opacity="0.7" />
          <path d="M0 620 Q360 500 760 630 T1440 580 L1440 900 L0 900 Z" fill="#d97706" opacity="0.75" />
          <path d="M0 730 Q480 630 980 750 T1440 700 L1440 900 L0 900 Z" fill="#92400e" opacity="0.88" />
        </svg>
      )}

      {settings.type === 'builtin' && settings.builtinId === 'library-study' && (
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full opacity-45">
          <rect x="80" y="120" width="280" height="620" fill="#1c1917" stroke="#57534e" strokeWidth="4" />
          <line x1="80" y1="260" x2="360" y2="260" stroke="#57534e" strokeWidth="4" />
          <line x1="80" y1="420" x2="360" y2="420" stroke="#57534e" strokeWidth="4" />
          <line x1="80" y1="580" x2="360" y2="580" stroke="#57534e" strokeWidth="4" />
          <circle cx="1080" cy="340" r="190" fill="#f59e0b" opacity="0.16" />
        </svg>
      )}

      {/* Uploaded image from IndexedDB */}
      {settings.type === 'uploaded-image' && mediaUrl && mediaKind === 'image' && (
        <img
          src={mediaUrl}
          alt="Custom study background"
          className={`absolute inset-0 w-full h-full ${fitClass}`}
          style={{
            filter: `blur(${settings.blur}px) brightness(${settings.brightness}%)`,
            transform: settings.blur > 0 ? 'scale(1.05)' : 'scale(1)',
          }}
        />
      )}

      {/* Uploaded looping video from IndexedDB */}
      {settings.type === 'uploaded-video' && mediaUrl && mediaKind === 'video' && (
        <video
          src={mediaUrl}
          autoPlay
          loop
          muted
          playsInline
          className={`absolute inset-0 w-full h-full ${fitClass}`}
          style={{
            filter: `blur(${settings.blur}px) brightness(${settings.brightness}%)`,
          }}
        />
      )}

      {/* External image URL (online only, falls back cleanly on error/offline) */}
      {safeExternalUrl && (
        <img
          src={safeExternalUrl}
          referrerPolicy="no-referrer"
          alt="Custom URL background"
          onError={() => setExternalFailed(true)}
          className={`absolute inset-0 w-full h-full ${fitClass}`}
          style={{
            filter: `blur(${settings.blur}px) brightness(${settings.brightness}%)`,
            transform: settings.blur > 0 ? 'scale(1.05)' : 'scale(1)',
          }}
        />
      )}

      {/* Canvas animation & subtle particles */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* User overlay color tint + DND gentle dim */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          backgroundColor: settings.overlayColor,
          opacity: Math.min(0.85, settings.overlayOpacity + (isDndActive ? 0.25 : 0)),
        }}
      />
    </div>
  );
};
