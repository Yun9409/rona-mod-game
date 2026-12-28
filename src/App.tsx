import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  FastForward,
  FileArchive,
  FileText,
  FolderOpen,
  FolderSearch,
  Gamepad2,
  Hand,
  Keyboard,
  Languages,
  Play,
  RefreshCw,
  RotateCw,
  ScanText,
  Search,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type {
  RonaGameEntry,
  RonaLocaleConfig,
  RonaPcRuntimeInfo,
} from './rona-sdk';
import moduleManifest from '../manifest.json';

interface CheatSnapshot {
  engine?: string;
  gold?: number;
  noClip?: boolean;
  actors?: Array<{ id: number; name: string; level: number; hp: number; mhp: number; mp: number; mmp: number }>;
  variables?: Array<{ id: number; name: string; value: number | string }>;
  switches?: Array<{ id: number; name: string; value: boolean }>;
}

const ZIP_CHARSETS = [
  { value: 'auto', label: '인코딩 자동' },
  { value: 'MS932', label: 'Shift-JIS · 일본어' },
  { value: 'EUC-KR', label: 'CP949 · 한국어' },
  { value: 'GBK', label: 'GBK · 중국어 간체' },
  { value: 'Big5', label: 'Big5 · 중국어 번체' },
  { value: 'UTF-8', label: 'UTF-8' },
];

const RPG_KEY_SPECS: Record<string, { inputName: string; key: string; code: string; keyCode: number }> = {
  up: { inputName: 'up', key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  down: { inputName: 'down', key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  left: { inputName: 'left', key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  right: { inputName: 'right', key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  ok: { inputName: 'ok', key: 'Enter', code: 'Enter', keyCode: 13 },
  cancel: { inputName: 'cancel', key: 'Escape', code: 'Escape', keyCode: 27 },
  shift: { inputName: 'shift', key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
};

function formatEngineLabel(engine: string): string {
  const map: Record<string, string> = {
    MZ: 'RPG Maker MZ',
    MV: 'RPG Maker MV',
    TYRANO: 'TyranoScript',
    UNITY: 'Unity WebGL',
    GODOT: 'Godot Web',
    HTML5: 'HTML5 / NW.js',
    WIN_UNITY: 'Unity PC (.exe)',
    WIN_UNREAL: 'Unreal PC (.exe)',
    WIN_RGSS: 'RPG Maker XP/VX/Ace',
    WIN_KIRIKIRI: 'Kirikiri (.exe)',
    WIN_WOLF: 'Wolf RPG (.exe)',
    WIN_RENPY: "Ren'Py PC (.exe)",
    WIN_EXE: 'Windows PC (.exe)',
  };
  return map[engine] || engine || 'RPG Maker';
}

export const App: React.FC = () => {
  const [platform, setPlatform] = useState<'android' | 'web'>('web');
  const [games, setGames] = useState<RonaGameEntry[]>([]);
  const [localeConfig, setLocaleConfig] = useState<RonaLocaleConfig | null>(null);
  const [pcRuntime, setPcRuntime] = useState<RonaPcRuntimeInfo | null>(null);
  const [zipCharset, setZipCharset] = useState('auto');
  const [searchQuery, setSearchQuery] = useState('');
  const [engineFilter, setEngineFilter] = useState<'all' | 'web' | 'pc'>('all');
  const [manualPath, setManualPath] = useState('');
  const [showPathInput, setShowPathInput] = useState(false);
  const [pcConfigOpenId, setPcConfigOpenId] = useState<string | null>(null);
  const [pcLogModal, setPcLogModal] = useState<{ title: string; path: string; content: string } | null>(null);
  const [busyText, setBusyText] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  // Active Game Session State
  const [activeGame, setActiveGame] = useState<RonaGameEntry | null>(null);
  const [directTouch, setDirectTouch] = useState(false);
  const [showPad, setShowPad] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);
  const [orientation, setOrientation] = useState<'landscape' | 'portrait' | 'auto'>('auto');
  const [aiTranslate, setAiTranslate] = useState(false);
  const aiTranslateRef = useRef(false);
  aiTranslateRef.current = aiTranslate;

  const [subtitle, setSubtitle] = useState<{
    translated: string;
    choices: string[];
    engine?: string;
    loading?: boolean;
  } | null>(null);
  const [screenBoxes, setScreenBoxes] = useState<
    Array<{ x: number; y: number; w: number; h: number; translated: string }>
  >([]);
  const [screenBusy, setScreenBusy] = useState(false);

  // Cheat Modal State
  const [cheatOpen, setCheatOpen] = useState(false);
  const [cheatSnap, setCheatSnap] = useState<CheatSnapshot | null>(null);
  const [goldDraft, setGoldDraft] = useState('');

  const loadAll = useCallback(async () => {
    if (!window.rona) return;
    try {
      const [info, list, locCfg, pcRt, prefs] = await Promise.all([
        window.rona.info.get(),
        window.rona.games.list(),
        window.rona.encoding.getConfig().catch(() => null),
        window.rona.games.getPcRuntimeStatus().catch(() => null),
        window.rona.games.getPrefs().catch(() => ({} as Record<string, unknown>)),
      ]);
      setPlatform(info.platform);
      document.documentElement.classList.toggle('dark', info.theme === 'dark');
      setGames(Array.isArray(list) ? list : []);
      if (locCfg) setLocaleConfig(locCfg);
      setPcRuntime(pcRt);
      if (typeof prefs.aiTranslate === 'boolean') setAiTranslate(prefs.aiTranslate);
      if (typeof prefs.showGamepad === 'boolean') setShowPad(prefs.showGamepad);
      if (typeof prefs.muted === 'boolean') setMuted(prefs.muted);
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : '게임 목록을 불러오지 못했습니다.',
      });
    }
  }, []);

  useEffect(() => {
    void loadAll();
    if (!window.rona) return;
    const unsubTheme = window.rona.ui.onThemeChange((theme) => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    });
    const unsubGameEvents = window.rona.bus.on('games.event', (env) => {
      const d = env.payload as Record<string, unknown> | undefined;
      if (!d || typeof d !== 'object') return;

      if (d.type === 'kora-rpg-ready') {
        void window.rona.games.sendSessionCommand({ type: 'kora-rpg-speed', speed });
        void window.rona.games.sendSessionCommand({ type: 'kora-rpg-mute', muted });
        void window.rona.games.sendSessionCommand({
          type: 'kora-rpg-translate-config',
          enabled: aiTranslateRef.current,
        });
      } else if (d.type === 'kora-rpg-dialogue' && aiTranslateRef.current) {
        const text = typeof d.text === 'string' ? d.text.trim() : '';
        const speaker = typeof d.speaker === 'string' ? d.speaker.trim() : '';
        const choices = Array.isArray(d.choices)
          ? d.choices.filter((c): c is string => typeof c === 'string')
          : [];
        if (!text && choices.length === 0) return;
        setSubtitle((prev) => ({
          translated: prev?.translated || 'AI 번역 중...',
          choices: prev?.choices || [],
          loading: true,
        }));
        void window.rona.games
          .translateDialogue({ speaker, text, choices })
          .then((res) => {
            setSubtitle({
              translated: res.translated,
              choices: res.choices || [],
              engine: res.usedEngine,
              loading: false,
            });
          })
          .catch((err) => {
            setSubtitle({
              translated: err instanceof Error ? err.message : '번역 실패',
              choices: [],
              loading: false,
            });
          });
      } else if (d.type === 'kora-rpg-cheat-res') {
        if (d.ok && d.snapshot && typeof d.snapshot === 'object') {
          const snap = d.snapshot as CheatSnapshot;
          setCheatSnap(snap);
          if (typeof snap.gold === 'number') setGoldDraft(String(snap.gold));
        }
      } else if (d.type === 'kora-rpg-capture-canvas-res') {
        if (d.ok && typeof d.dataUrl === 'string' && d.dataUrl) {
          void window.rona.games
            .translateScreen({ imageDataUrl: d.dataUrl })
            .then((res) => {
              setScreenBoxes(res.boxes || []);
              if (!res.boxes || res.boxes.length === 0) {
                void window.rona.ui.toast('화면에서 번역할 외국어 텍스트를 찾지 못했습니다.');
              }
            })
            .catch((err) => {
              void window.rona.ui.toast(
                err instanceof Error ? err.message : '화면 비전 번역 실패',
                { tone: 'error' }
              );
            })
            .finally(() => setScreenBusy(false));
        } else {
          setScreenBusy(false);
        }
      }
    });
    return () => {
      unsubTheme();
      unsubGameEvents();
    };
  }, [loadAll, muted, speed]);

  const handleExitGameRef = useRef<(() => Promise<void>) | null>(null);
  const backStateRef = useRef({
    hasPcLog: false,
    cheatOpen: false,
    hasScreenBoxes: false,
    hasActiveGame: false,
    hasPcConfig: false,
    showPathInput: false,
  });
  backStateRef.current = {
    hasPcLog: Boolean(pcLogModal),
    cheatOpen,
    hasScreenBoxes: screenBoxes.length > 0,
    hasActiveGame: Boolean(activeGame),
    hasPcConfig: Boolean(pcConfigOpenId),
    showPathInput,
  };

  useEffect(() => {
    const reg = window.rona?.navigation?.registerBackHandler;
    if (!reg) return;
    return reg(() => {
      const s = backStateRef.current;
      if (s.hasPcLog) {
        setPcLogModal(null);
        return true;
      }
      if (s.cheatOpen) {
        setCheatOpen(false);
        return true;
      }
      if (s.hasScreenBoxes) {
        setScreenBoxes([]);
        return true;
      }
      if (s.hasActiveGame) {
        void handleExitGameRef.current?.();
        return true;
      }
      if (s.hasPcConfig) {
        setPcConfigOpenId(null);
        return true;
      }
      if (s.showPathInput) {
        setShowPathInput(false);
        return true;
      }
      return false;
    });
  }, []);

  // Make body transparent while active game stage is running behind the HUD
  useEffect(() => {
    document.documentElement.style.background = activeGame ? 'transparent' : '';
    document.body.style.background = activeGame ? 'transparent' : '';
  }, [activeGame]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((g) => {
      const isPc = (g.engine || '').startsWith('WIN_');
      if (engineFilter === 'pc' && !isPc) return false;
      if (engineFilter === 'web' && isPc) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.engine.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [games, searchQuery, engineFilter]);

  const handleImportZip = async () => {
    if (!window.rona) return;
    setBusyText('게임 ZIP 압축 해제 및 엔진 분석 중...');
    setNotice(null);
    try {
      const added = await window.rona.games.importZip({ charset: zipCharset });
      if (added) {
        await loadAll();
        setNotice({ kind: 'info', text: `"${added.title}" 게임을 라이브러리에 추가했습니다.` });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('취소')) setNotice({ kind: 'error', text: msg });
    } finally {
      setBusyText(null);
    }
  };

  const handlePickFolder = async () => {
    if (!window.rona) return;
    setBusyText('게임 폴더 분석 중...');
    setNotice(null);
    try {
      const added = await window.rona.games.pickFolder();
      if (added) {
        await loadAll();
        setNotice({ kind: 'info', text: `"${added.title}" 폴더를 등록했습니다.` });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('취소')) setNotice({ kind: 'error', text: msg });
    } finally {
      setBusyText(null);
    }
  };

  const handleScanDevice = async () => {
    if (!window.rona) return;
    setBusyText('기기 저장소 내 게임을 자동 스캔하는 중...');
    setNotice(null);
    try {
      const res = await window.rona.games.scanDevice();
      setGames(res.games || []);
      setNotice({
        kind: 'info',
        text: `스캔 완료: 총 ${(res.games || []).length}개 게임 확인 (신규 ${res.addedCount}개)`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : '스캔 실패' });
    } finally {
      setBusyText(null);
    }
  };

  const handleRegisterPath = async () => {
    if (!window.rona || !manualPath.trim()) return;
    setBusyText('지정 경로 게임 확인 중...');
    try {
      const added = await window.rona.games.registerPath(manualPath.trim());
      setManualPath('');
      setShowPathInput(false);
      await loadAll();
      setNotice({ kind: 'info', text: `"${added.title}" 경로를 등록했습니다.` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : '경로 등록 실패' });
    } finally {
      setBusyText(null);
    }
  };

  const handleLaunchGame = async (game: RonaGameEntry) => {
    if (!window.rona) return;
    if ((game.engine || '').startsWith('WIN_')) {
      setBusyText(`GameNative로 "${game.title}" 실행 준비 중...`);
      try {
        await window.rona.games.launchPcGame({
          gameId: game.id,
          title: game.title,
          exePath: game.exePath || game.pcExeCandidates?.[0] || '',
          rootPath: game.rootPath,
          containerId: game.pcContainerId,
          screenSize: game.pcScreenSize,
          overrideContainerConfig: game.pcOverrideContainerConfig,
          locale: game.locale,
          execArgs: game.pcExecArgs,
          launchMode: game.pcLaunchMode || 'wrapper',
        });
        setNotice({
          kind: 'info',
          text: `"${game.title}" PC 런타임 실행 신호를 전달했습니다.`,
        });
      } catch (err) {
        setNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'PC 게임 실행 실패',
        });
      } finally {
        setBusyText(null);
      }
      return;
    }

    setBusyText(`"${game.title}" 스테이지 준비 중...`);
    try {
      await window.rona.games.startSession({
        gameId: game.id,
        directTouch: false,
        orientation,
      });
      setDirectTouch(false);
      setSubtitle(null);
      setScreenBoxes([]);
      setCheatOpen(false);
      setActiveGame(game);
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : '게임 실행에 실패했습니다.',
      });
    } finally {
      setBusyText(null);
    }
  };

  const handleExitGame = async () => {
    await window.rona?.games.stopSession().catch(() => undefined);
    setActiveGame(null);
    setCheatOpen(false);
    setScreenBoxes([]);
    setSubtitle(null);
  };
  handleExitGameRef.current = handleExitGame;

  const handleToggleDirectTouch = async () => {
    const next = !directTouch;
    setDirectTouch(next);
    if (next) setCheatOpen(false);
    await window.rona?.games.setSessionLayout({
      directTouch: next,
      topInsetPx: 46,
    });
  };

  const sendVirtualKey = (keyId: string, down: boolean) => {
    const spec = RPG_KEY_SPECS[keyId];
    if (!spec) return;
    void window.rona?.games.sendSessionCommand({
      type: 'kora-rpg-key',
      action: down ? 'down' : 'up',
      inputName: spec.inputName,
      key: spec.key,
      code: spec.code,
      keyCode: spec.keyCode,
    });
  };

  const handleCycleSpeed = () => {
    const order = [1, 1.5, 2, 3];
    const next = order[(order.indexOf(speed) + 1) % order.length] || 1;
    setSpeed(next);
    void window.rona?.games.sendSessionCommand({ type: 'kora-rpg-speed', speed: next });
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    void window.rona?.games.savePrefs({ muted: next });
    void window.rona?.games.sendSessionCommand({ type: 'kora-rpg-mute', muted: next });
  };

  const handleToggleAiTranslate = () => {
    const next = !aiTranslate;
    setAiTranslate(next);
    if (!next) setSubtitle(null);
    void window.rona?.games.savePrefs({ aiTranslate: next });
    void window.rona?.games.sendSessionCommand({
      type: 'kora-rpg-translate-config',
      enabled: next,
    });
  };

  const handleCycleOrientation = () => {
    const next =
      orientation === 'auto' ? 'landscape' : orientation === 'landscape' ? 'portrait' : 'auto';
    setOrientation(next);
    void window.rona?.games.setSessionLayout({ orientation: next });
  };

  const handleTriggerScreenOcr = async () => {
    if (directTouch) {
      setDirectTouch(false);
      await window.rona?.games.setSessionLayout({ directTouch: false, topInsetPx: 46 });
    }
    setScreenBusy(true);
    void window.rona?.games.sendSessionCommand({ type: 'kora-rpg-capture-canvas' });
  };

  const handleOpenCheat = async () => {
    if (directTouch) {
      setDirectTouch(false);
      await window.rona?.games.setSessionLayout({ directTouch: false, topInsetPx: 46 });
    }
    setCheatOpen((prev) => {
      const next = !prev;
      if (next) {
        void window.rona?.games.sendSessionCommand({
          type: 'kora-rpg-cheat-req',
          op: 'snapshot',
        });
      }
      return next;
    });
  };

  useEffect(() => {
    if (directTouch || !cheatOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setCheatOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [directTouch, cheatOpen]);

  // ==================== Active Game HUD View ====================
  if (activeGame) {
    return (
      <div className="relative w-full h-full overflow-hidden select-none text-white bg-transparent">
        {/* Top Floating Control Bar */}
        <div className="h-[46px] px-2.5 bg-slate-950/85 backdrop-blur-md border-b border-white/12 flex items-center justify-between gap-1.5 z-30">
          <button
            type="button"
            onClick={() => void handleExitGame()}
            className="h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="max-w-[110px] truncate">{activeGame.title}</span>
          </button>

          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => void handleToggleDirectTouch()}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                directTouch ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-200'
              }`}
              title="캔버스 직접 터치 모드 전환"
            >
              <Hand className="w-3.5 h-3.5" />
              <span>{directTouch ? '직접 터치 중' : '패드 HUD'}</span>
            </button>

            <button
              type="button"
              onClick={handleCycleSpeed}
              className="h-8 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 shrink-0"
            >
              <FastForward className="w-3.5 h-3.5 text-amber-300" />
              <span>{speed}x</span>
            </button>

            <button
              type="button"
              onClick={handleToggleAiTranslate}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                aiTranslate ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-200'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>AI 자막</span>
            </button>

            <button
              type="button"
              disabled={screenBusy}
              onClick={() => void handleTriggerScreenOcr()}
              className="h-8 px-2.5 rounded-xl bg-violet-500/30 hover:bg-violet-500/45 border border-violet-400/30 text-[11px] font-semibold flex items-center gap-1 shrink-0"
            >
              <ScanText className="w-3.5 h-3.5" />
              <span>{screenBusy ? '분석중' : '화면번역'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleOpenCheat()}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                cheatOpen ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>치트</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleCycleOrientation}
              className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              title={`화면 회전: ${orientation}`}
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live AI Subtitle Overlay */}
        {!directTouch && aiTranslate && subtitle && (
          <div className="absolute top-[56px] left-1/2 -translate-x-1/2 z-20 w-[min(94%,620px)] rounded-2xl bg-slate-950/88 backdrop-blur-md border border-sky-400/35 px-4 py-2.5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{subtitle.translated}</p>
                {subtitle.choices.length > 0 && (
                  <div className="pt-1 border-t border-white/10 flex flex-wrap gap-3 text-xs text-sky-200">
                    {subtitle.choices.map((c, idx) => (
                      <span key={`${idx}-${c}`}>
                        {idx + 1}. {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSubtitle(null)}
                className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Vision Screen Translation Bounding Boxes */}
        {!directTouch && screenBoxes.length > 0 && (
          <div className="absolute inset-x-0 top-[46px] bottom-0 z-20 pointer-events-none">
            {screenBoxes.map((b, i) => (
              <div
                key={`${i}-${b.x}-${b.y}`}
                style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, minHeight: `${b.h}%` }}
                className="absolute rounded-lg bg-slate-950/90 border border-violet-400/50 px-2 py-1 text-xs text-white shadow-lg"
              >
                {b.translated}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setScreenBoxes([])}
              className="pointer-events-auto absolute top-2 right-3 h-8 px-3 rounded-xl bg-violet-600 text-xs font-semibold"
            >
              화면번역 닫기
            </button>
          </div>
        )}

        {/* RPG Maker Live Cheat Sheet */}
        {!directTouch &&
          cheatOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role="dialog"
              aria-label="실시간 게임 치트"
              className="fixed top-[54px] right-3 z-[160] w-[min(92vw,340px)] max-h-[min(75dvh,calc(100dvh-66px))] overflow-y-auto select-none text-white rounded-2xl bg-slate-950/92 backdrop-blur-md border border-amber-400/40 p-4 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300">실시간 게임 치트</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      void window.rona?.games.sendSessionCommand({
                        type: 'kora-rpg-cheat-req',
                        op: 'snapshot',
                      })
                    }
                    className="h-7 px-2 rounded-lg bg-white/10 text-xs"
                  >
                    새로고침
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheatOpen(false)}
                    className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={goldDraft}
                  onChange={(e) => setGoldDraft(e.target.value)}
                  placeholder="소지금"
                  className="flex-1 min-w-0 h-9 rounded-xl bg-white/10 border border-white/15 px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    void window.rona?.games.sendSessionCommand({
                      type: 'kora-rpg-cheat-req',
                      op: 'setGold',
                      value: Number(goldDraft) || 0,
                    });
                  }}
                  className="h-9 px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  골드 적용
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void window.rona?.games.sendSessionCommand({
                      type: 'kora-rpg-cheat-req',
                      op: 'healAll',
                    })
                  }
                  className="h-9 rounded-xl bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-semibold"
                >
                  파티 전체 회복
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void window.rona?.games.sendSessionCommand({
                      type: 'kora-rpg-cheat-req',
                      op: 'toggleNoClip',
                    })
                  }
                  className="h-9 rounded-xl bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-semibold"
                >
                  벽 통과 토글 {cheatSnap?.noClip ? '(ON)' : ''}
                </button>
              </div>

              {cheatSnap?.actors && cheatSnap.actors.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-white/10">
                  <p className="text-xs text-slate-400 font-semibold">파티 캐릭터</p>
                  {cheatSnap.actors.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl bg-white/5 px-2.5 py-2 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold">
                          {a.name} <span className="text-amber-300">Lv.{a.level}</span>
                        </div>
                        <div className="text-xs text-slate-400">
                          HP {a.hp}/{a.mhp} · MP {a.mp}/{a.mmp}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void window.rona?.games.sendSessionCommand({
                            type: 'kora-rpg-cheat-req',
                            op: 'setActorLevel',
                            actorId: a.id,
                            level: Math.min(99, (a.level || 1) + 5),
                          })
                        }
                        className="h-7 px-2.5 rounded-lg bg-amber-500/25 text-amber-200 text-xs font-semibold"
                      >
                        Lv +5
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>,
            document.body
          )}

        {/* Virtual Gamepad Overlay */}
        {!directTouch && showPad && (
          <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between pointer-events-none z-20">
            {/* 4-Way D-Pad */}
            <div className="pointer-events-auto relative w-32 h-32 rounded-full bg-slate-950/55 backdrop-blur-md border border-white/20 shadow-xl">
              {(
                [
                  { id: 'up', cls: 'top-1 left-1/2 -translate-x-1/2', icon: ChevronUp },
                  { id: 'down', cls: 'bottom-1 left-1/2 -translate-x-1/2', icon: ChevronDown },
                  { id: 'left', cls: 'left-1 top-1/2 -translate-y-1/2', icon: ChevronLeft },
                  { id: 'right', cls: 'right-1 top-1/2 -translate-y-1/2', icon: ChevronRight },
                ] as const
              ).map(({ id, cls, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onPointerDown={() => sendVirtualKey(id, true)}
                  onPointerUp={() => sendVirtualKey(id, false)}
                  onPointerCancel={() => sendVirtualKey(id, false)}
                  onPointerLeave={() => sendVirtualKey(id, false)}
                  className={`absolute ${cls} w-10 h-10 rounded-xl bg-white/15 active:bg-emerald-500/70 flex items-center justify-center`}
                >
                  <Icon className="w-5 h-5" />
                </button>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="pointer-events-auto grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'shift', label: '대시', tone: 'bg-white/15' },
                  { id: 'cancel', label: '취소/메뉴', tone: 'bg-rose-500/45' },
                  { id: 'ok', label: '확인', tone: 'bg-emerald-500/65 col-span-2 h-12' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onPointerDown={() => sendVirtualKey(btn.id, true)}
                  onPointerUp={() => sendVirtualKey(btn.id, false)}
                  onPointerCancel={() => sendVirtualKey(btn.id, false)}
                  className={`min-w-[64px] h-11 px-3 rounded-2xl ${btn.tone} backdrop-blur-md border border-white/25 text-xs font-bold active:scale-95 shadow-lg`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== Library & PC Launcher View ====================
  return (
    <div className="min-h-full bg-[var(--kora-bg)] text-[var(--kora-text)] overflow-y-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Header & Import Actions */}
        <section className="kora-surface rounded-[22px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'color-mix(in srgb, #188038 13%, transparent)',
                  border: '1px solid color-mix(in srgb, #188038 24%, transparent)',
                  color: '#188038',
                }}
              >
                <Gamepad2 className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--kora-text)]">
                    게임 플레이어
                  </h1>
                  <span className="px-2 py-0.5 rounded-lg text-[11px] font-mono font-medium tabular-nums bg-[var(--kora-accent-soft)] text-[var(--kora-accent-text)]">
                    v{moduleManifest.version}
                  </span>
                </div>
                <p className="text-xs text-[var(--kora-text-secondary)]">
                  RPG Maker MV/MZ · HTML5 웹 게임 · Windows PC 게임을 실행하고 번역합니다
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void window.rona?.ui.navigate('locale')}
              className="kora-btn-glass h-9 px-3.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 self-start sm:self-auto"
            >
              <Languages className="w-4 h-4 text-[var(--kora-accent-text)]" strokeWidth={1.75} />
              <span>언어 복구</span>
            </button>
          </div>

          <div className="space-y-2">
            <select
              value={zipCharset}
              onChange={(e) => setZipCharset(e.target.value)}
              aria-label="ZIP 파일명 인코딩"
              className="kora-input h-10 w-full min-w-0 rounded-xl px-3 text-xs font-medium"
            >
              {ZIP_CHARSETS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={Boolean(busyText) || platform !== 'android'}
                onClick={() => void handleImportZip()}
                className="kora-btn-primary h-10 w-full px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 disabled:opacity-45"
              >
                <FileArchive className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">ZIP 게임 추가</span>
              </button>

              <button
                type="button"
                disabled={Boolean(busyText) || platform !== 'android'}
                onClick={() => void handlePickFolder()}
                className="kora-btn-glass h-10 w-full px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 disabled:opacity-45"
              >
                <FolderOpen className="w-4 h-4 shrink-0 text-[var(--kora-accent-text)]" strokeWidth={1.75} />
                <span className="truncate">폴더 선택</span>
              </button>

              <button
                type="button"
                disabled={Boolean(busyText) || platform !== 'android'}
                onClick={() => void handleScanDevice()}
                className="kora-btn-glass h-10 w-full px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0 disabled:opacity-45"
              >
                <FolderSearch className="w-4 h-4 shrink-0 text-[var(--kora-accent-text)]" strokeWidth={1.75} />
                <span className="truncate">기기 스캔</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPathInput((v) => !v)}
                className="kora-btn-glass h-10 w-full px-3 rounded-xl text-xs font-medium flex items-center justify-center whitespace-nowrap min-w-0"
              >
                <span className="truncate">경로 입력</span>
              </button>
            </div>
          </div>

          {showPathInput && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={manualPath}
                onChange={(e) => setManualPath(e.target.value)}
                placeholder="/storage/emulated/0/Download/KoraPcGames/MyGame"
                className="kora-input flex-1 min-w-0 h-10 rounded-xl px-3 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => void handleRegisterPath()}
                className="kora-btn-primary h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
              >
                등록
              </button>
            </div>
          )}

          {busyText && (
            <div className="rounded-xl bg-[var(--kora-accent-soft)] border border-[var(--kora-border-strong)] px-4 py-2.5 text-xs text-[var(--kora-accent-text)] flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 break-words">{busyText}</span>
            </div>
          )}

          {notice && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs flex items-center justify-between gap-2 border ${
                notice.kind === 'error'
                  ? 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-200'
                  : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              <span className="min-w-0 flex-1 break-words">{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="shrink-0">
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </section>

        {/* GameNative PC Runtime & Korean IME Bridge Bar */}
        {platform === 'android' && (
          <section className="kora-surface rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--kora-text)]">GameNative PC 런타임</span>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-medium tabular-nums ${
                    pcRuntime?.installed
                      ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--kora-surface-2)] text-[var(--kora-text-muted)]'
                  }`}
                >
                  {pcRuntime?.installed
                    ? `설치됨 ${pcRuntime.versionName || ''}`
                    : '미설치'}
                </span>
              </div>
              <p className="text-xs text-[var(--kora-text-muted)]">
                Windows .exe 실행 · 한글 IME 오버레이 및 메모리 치트 브릿지 연동
              </p>
            </div>

            <div className={`grid ${pcRuntime?.installed ? 'grid-cols-2' : 'grid-cols-1'} sm:flex items-center gap-2 shrink-0 w-full sm:w-auto`}>
              {!pcRuntime?.installed ? (
                <button
                  type="button"
                  onClick={() => void window.rona?.games.installPcRuntime().then(() => loadAll())}
                  className="kora-btn-primary h-9 w-full sm:w-auto px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>GameNative 설치</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void window.rona?.games.startPcImeOverlay()}
                    className="kora-btn-glass h-9 w-full px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0"
                  >
                    <Keyboard className="w-3.5 h-3.5 text-[var(--kora-accent-text)] shrink-0" strokeWidth={1.75} />
                    <span className="truncate">한글 IME · 치트</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void window.rona?.games.openPcRuntimeApp({ startOverlay: true })}
                    className="kora-btn-primary h-9 w-full px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap min-w-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">GameNative 열기</span>
                  </button>
                </>
              )}
            </div>
          </section>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="kora-segmented-track grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl">
            {(
              [
                { id: 'all', label: '전체', count: games.length },
                { id: 'web', label: 'RPG · 웹' },
                { id: 'pc', label: 'Windows PC' },
              ] as ReadonlyArray<{ id: 'all' | 'web' | 'pc'; label: string; count?: number }>
            ).map((tab) => {
              const active = engineFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEngineFilter(tab.id)}
                  className={`h-8 px-3 rounded-[8px] text-xs truncate inline-flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'kora-segmented-thumb text-[var(--kora-text)] font-semibold'
                      : 'text-[var(--kora-text-secondary)] hover:text-[var(--kora-text)] font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span className="font-mono text-[10px] tabular-nums opacity-75">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[var(--kora-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="게임 검색"
              className="kora-input w-full h-9 pl-9 pr-3 rounded-xl text-xs"
            />
          </div>
        </div>

        {/* Game Cards Grid */}
        {filteredGames.length === 0 ? (
          <div className="kora-surface rounded-[22px] border-dashed p-10 text-center space-y-2">
            <Gamepad2 className="w-7 h-7 text-[var(--kora-text-muted)] mx-auto" strokeWidth={1.75} />
            <p className="text-sm font-semibold text-[var(--kora-text)]">등록된 게임이 없습니다</p>
            <p className="text-xs text-[var(--kora-text-muted)]">
              상단 ZIP 게임 추가, 폴더 선택, 또는 기기 스캔으로 게임을 불러오세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGames.map((game) => {
              const isPc = (game.engine || '').startsWith('WIN_');
              const curOverride = localeConfig?.gameOverrides?.[game.id] || '';
              return (
                <article
                  key={game.id}
                  className="kora-surface rounded-[22px] overflow-hidden flex flex-col justify-between hover:border-[var(--kora-border-strong)]"
                >
                  <button
                    type="button"
                    onClick={() => void handleLaunchGame(game)}
                    className="relative aspect-video w-full bg-[var(--kora-surface-2)] overflow-hidden text-left group"
                  >
                    {game.coverDataUrl ? (
                      <img
                        src={game.coverDataUrl}
                        alt={game.title}
                        className="w-full h-full object-cover transition-opacity duration-150 group-hover:opacity-95"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#12161F] flex flex-col items-center justify-center gap-1.5 text-[var(--kora-text-muted)]">
                        <Gamepad2 className="w-8 h-8" strokeWidth={1.5} />
                        <span className="text-xs font-medium">{formatEngineLabel(game.engine)}</span>
                      </div>
                    )}
                    <div className="kora-btn-primary absolute bottom-3 right-3 w-10 h-10 rounded-xl flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </button>

                  <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[var(--kora-text)] truncate">{game.title}</h3>
                          <p className="text-xs text-[var(--kora-text-muted)]">
                            {formatEngineLabel(game.engine)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void window.rona?.games.remove(game.id).then(() => loadAll())
                          }
                          className="h-8 w-8 rounded-lg text-[var(--kora-text-muted)] hover:text-rose-500 flex items-center justify-center shrink-0"
                          title="게임 목록에서 제거"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>

                      {localeConfig && (
                        <select
                          value={curOverride}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextCfg: RonaLocaleConfig = {
                              ...localeConfig,
                              gameOverrides: { ...localeConfig.gameOverrides },
                            };
                            if (!val) delete nextCfg.gameOverrides[game.id];
                            else nextCfg.gameOverrides[game.id] = val;
                            setLocaleConfig(nextCfg);
                            void window.rona?.encoding.saveConfig(nextCfg);
                          }}
                          className="kora-input w-full h-9 rounded-xl px-2.5 text-xs"
                        >
                          <option value="">로케일: 기본 프로필 따름</option>
                          <option value="off">로케일: 이 게임만 끄기</option>
                          {localeConfig.profiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              로케일: {p.name}
                            </option>
                          ))}
                        </select>
                      )}

                      {isPc && (
                        <div className="space-y-2 pt-0.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPcConfigOpenId((prev) => (prev === game.id ? null : game.id))
                              }
                              className="kora-btn-glass flex-1 h-8 px-2.5 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1"
                            >
                              <Wrench className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>
                                실행 설정 · {game.pcLaunchMode === 'direct_exe' ? '직접 .exe' : '래퍼'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void window.rona?.games
                                  .readPcGameLaunchLog({
                                    exePath: game.exePath,
                                    rootPath: game.rootPath,
                                  })
                                  .then((res) =>
                                    setPcLogModal({
                                      title: game.title,
                                      path: res.path,
                                      content: res.content || '기록된 실행 로그가 없습니다.',
                                    })
                                  )
                              }
                              className="kora-btn-glass h-8 px-2.5 rounded-xl text-[11px] font-medium flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>로그</span>
                            </button>
                          </div>

                          {pcConfigOpenId === game.id && (
                            <div className="kora-glass-tile rounded-xl p-2.5 space-y-2 text-[11px]">
                              <div className="grid grid-cols-2 gap-1.5">
                                {(['wrapper', 'direct_exe'] as const).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() =>
                                      void window.rona?.games
                                        .updatePcGameConfig({ gameId: game.id, launchMode: mode })
                                        .then(() => loadAll())
                                    }
                                    className={`h-8 rounded-lg border font-medium ${
                                      (game.pcLaunchMode || 'wrapper') === mode
                                        ? 'border-[var(--kora-accent)] bg-[var(--kora-accent-soft)] text-[var(--kora-accent-text)] font-semibold'
                                        : 'border-[var(--kora-border)] text-[var(--kora-text-secondary)]'
                                    }`}
                                  >
                                    {mode === 'wrapper' ? 'kora_launch.bat' : '.exe 직접 실행'}
                                  </button>
                                ))}
                              </div>
                              {game.pcExeCandidates && game.pcExeCandidates.length > 1 && (
                                <select
                                  value={game.exePath || game.pcExeCandidates[0]}
                                  onChange={(e) =>
                                    void window.rona?.games
                                      .updatePcGameConfig({
                                        gameId: game.id,
                                        exePath: e.target.value,
                                      })
                                      .then(() => loadAll())
                                  }
                                  className="kora-input w-full h-8 rounded-lg px-2 text-[11px]"
                                >
                                  {game.pcExeCandidates.map((cand) => (
                                    <option key={cand} value={cand}>
                                      {cand.split(/[\\/]/).pop()}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {pcLogModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] bg-[var(--kora-surface-modal)] border border-[var(--kora-border-strong)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="min-w-0 flex-1 text-sm font-semibold text-[var(--kora-text)] truncate">
                {pcLogModal.title} · 실행 로그
              </h3>
              <button
                type="button"
                onClick={() => setPcLogModal(null)}
                className="kora-btn-glass h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
            <p className="text-[11px] font-mono text-[var(--kora-text-muted)] break-all">{pcLogModal.path}</p>
            <pre className="max-h-72 overflow-auto rounded-xl bg-[#0B0D14] text-slate-100 p-3 text-[11px] font-mono whitespace-pre-wrap">
              {pcLogModal.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
