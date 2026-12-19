import React, { useState, useEffect, useRef } from 'react';
import { FastForward } from 'lucide-react';

interface VideoSplashScreenProps {
  videoUrl?: string;
  storeName?: string;
  storeLogoUrl?: string;
  durationSeconds?: number;
  onFinish: () => void;
  canEdit?: boolean;
  onOpenSettings?: () => void;
}

// Vídeo oficial processado com fundo preto puro (#000000) a partir do arquivo enviado
export const DEFAULT_SPLASH_VIDEO = "/assets/mulher-carrinho-fundo-preto.mp4";

const STATUS_MESSAGES = [
  "Carregando ofertas do dia...",
  "Preparando encarte digital...",
  "Quase pronto..."
];

export const VideoSplashScreen: React.FC<VideoSplashScreenProps> = ({
  videoUrl,
  storeName = "PromoMarket",
  storeLogoUrl,
  durationSeconds = 5,
  onFinish
}) => {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(durationSeconds);
  const [statusIndex, setStatusIndex] = useState<number>(0);
  const [logoError, setLogoError] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<boolean>(false);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finishedRef = useRef<boolean>(false);

  const effectiveVideoUrl = videoUrl && videoUrl.trim() !== '' ? videoUrl : DEFAULT_SPLASH_VIDEO;
  const shouldShowLogo = Boolean(storeLogoUrl && storeLogoUrl.trim() !== '' && !logoError);

  const handleFinishWithFade = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setIsFadingOut(true);
    setTimeout(() => {
      onFinish();
    }, 550);
  };

  // Timer de 5 segundos, contagem regressiva e atualização das mensagens de status
  useEffect(() => {
    const finishTimeout = setTimeout(() => {
      handleFinishWithFade();
    }, durationSeconds * 1000);

    const secondsInterval = setInterval(() => {
      setSecondsRemaining((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const statusInterval = setInterval(() => {
      setStatusIndex((prev) => Math.min(prev + 1, STATUS_MESSAGES.length - 1));
    }, Math.max(1200, Math.floor((durationSeconds * 1000) / STATUS_MESSAGES.length)));

    return () => {
      clearTimeout(finishTimeout);
      clearInterval(secondsInterval);
      clearInterval(statusInterval);
    };
  }, [durationSeconds]);

  // Autoplay mudo garantido em navegadores modernos
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = true;
      videoRef.current.play().catch((err) => {
        console.warn("Autoplay da splash bloqueado:", err);
      });
    }
  }, [effectiveVideoUrl]);

  const isCustomFullscreenVideo =
    Boolean(videoUrl && videoUrl.trim() !== '') &&
    videoUrl !== DEFAULT_SPLASH_VIDEO;

  return (
    <div
      className={`fixed inset-0 z-[99999] bg-black flex flex-col items-center justify-center p-6 overflow-hidden select-none transition-opacity duration-500 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Botão sutil para pular */}
      <button
        type="button"
        onClick={handleFinishWithFade}
        className="absolute top-5 right-5 z-30 flex items-center space-x-1.5 px-3.5 py-2 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 rounded-xl border border-zinc-800 text-xs font-bold transition-all cursor-pointer active:scale-95"
      >
        <span>Pular ({secondsRemaining}s)</span>
        <FastForward className="w-3.5 h-3.5 text-emerald-400" />
      </button>

      {/* Caso o lojista envie um vídeo promocional próprio diferente do padrão, exibe sobre fundo preto */}
      {isCustomFullscreenVideo && !videoError && (
        <video
          ref={videoRef}
          src={effectiveVideoUrl}
          autoPlay
          muted
          playsInline
          onError={() => setVideoError(true)}
          className="absolute inset-0 w-full h-full object-contain bg-black opacity-90"
        />
      )}

      {/* Conteúdo principal centralizado sobre fundo preto */}
      <div className="relative z-20 w-full max-w-md mx-auto flex flex-col items-center text-center space-y-8">
        {/* Logotipo Oficial ou Fallback */}
        {shouldShowLogo ? (
          <img
            src={storeLogoUrl}
            alt={storeName}
            onError={() => setLogoError(true)}
            className="w-60 sm:w-72 max-h-40 object-contain mx-auto drop-shadow-2xl"
          />
        ) : (
          <div className="space-y-1.5">
            <h1 className="text-4xl sm:text-5xl font-extrabold text-white tracking-wider">
              {storeName.toUpperCase()}
            </h1>
            <p className="text-sm font-semibold text-amber-400">
              Ofertas, encartes e promoções em tempo real.
            </p>
          </div>
        )}

        {/* Barra de Carregamento de 5 Segundos com Vídeo (Fundo Preto Mesclado) */}
        <div className="w-full space-y-2.5 pt-28 relative">
          {/* Vídeo da Mulher com Carrinho (Fundo Preto Mesclado) */}
          {!isCustomFullscreenVideo && !videoError && (
            <div
              className="absolute top-0 left-0 w-32 h-28 pointer-events-none animate-cart-track"
              style={{ animationDuration: `${durationSeconds}s` }}
            >
              <video
                ref={videoRef}
                src={effectiveVideoUrl}
                autoPlay
                loop
                muted
                playsInline
                onError={() => setVideoError(true)}
                className="w-full h-full object-contain mix-blend-screen"
              />
            </div>
          )}

          {/* Trilha da Barra */}
          <div className="w-full bg-zinc-900 h-2.5 rounded-full overflow-hidden border border-zinc-800 p-0.5 shadow-inner">
            <div
              className="bg-gradient-to-r from-emerald-600 via-emerald-400 to-amber-400 h-full rounded-full animate-splash-bar"
              style={{ animationDuration: `${durationSeconds}s` }}
            />
          </div>

          {/* Textos de Status */}
          <div className="flex justify-between items-center text-[11px] text-zinc-400 font-medium tracking-wide">
            <span>{STATUS_MESSAGES[statusIndex]}</span>
            <span className="text-amber-400 font-bold">v1.0</span>
          </div>
        </div>
      </div>
    </div>
  );
};
