import React, { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Share, X } from 'lucide-react';
import { usePWAInstall, type BrowserKind } from '../hooks/usePWAInstall';

function getBrowserInstructions(kind: BrowserKind): {
  title: string;
  steps: string[];
  note?: string;
} {
  switch (kind) {
    case 'ios-safari':
      return {
        title: 'Instalar no iPhone / iPad',
        steps: [
          'Toque no botão Compartilhar (ícone de quadrado com seta para cima) na barra do Safari.',
          'Role a lista para baixo e toque em "Adicionar à Tela de Início".',
          'Confirme tocando em "Adicionar" no canto superior direito.',
        ],
      };
    case 'android-chrome':
      return {
        title: 'Instalar no Android (Chrome)',
        steps: [
          'Toque no menu ⋮ no canto superior direito do Chrome.',
          'Toque em "Instalar aplicativo" ou "Adicionar à tela inicial".',
          'Confirme a instalação para abrir o jogo em tela cheia e offline.',
        ],
      };
    case 'edge':
      return {
        title: 'Instalar no Microsoft Edge',
        steps: [
          'Clique no ícone de aplicativo disponível na barra de endereços ou abra o menu ⋯.',
          'Selecione "Aplicativos" → "Instalar Davi e os Juízes — Boss Rush".',
          'Confirme para criar o atalho e jogar mesmo sem internet.',
        ],
      };
    case 'desktop-chrome':
      return {
        title: 'Instalar no Google Chrome',
        steps: [
          'Clique no ícone de instalação (computador com seta) na barra de endereços.',
          'Ou abra o menu ⋮ → "Salvar e compartilhar" → "Instalar página como app".',
          'Confirme para adicionar o jogo ao seu computador e jogar offline.',
        ],
      };
    case 'firefox':
      return {
        title: 'Instalar no Firefox',
        steps: [
          'No Firefox para Android, toque no menu ⋮ → "Instalar" ou "Adicionar à tela inicial".',
          'No computador, recomendamos abrir este endereço no Chrome ou Edge para instalar como aplicativo.',
        ],
      };
    case 'desktop-safari':
      return {
        title: 'Instalar no Safari (Mac)',
        steps: [
          'No menu superior do Safari, clique em "Arquivo" → "Adicionar ao Dock".',
          'Confirme o nome e clique em "Adicionar".',
        ],
      };
    default:
      return {
        title: 'Como instalar o jogo',
        steps: [
          'Abra o menu do navegador e procure por "Instalar aplicativo" ou "Adicionar à tela inicial".',
          'No iPhone/iPad, use o botão Compartilhar do Safari → "Adicionar à Tela de Início".',
        ],
      };
  }
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, justInstalled, inIframe, browserKind, installStatus, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Show brief confirmation right after the user accepts installation
  if (justInstalled) {
    return (
      <div
        role="status"
        className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#7be0b5]/55 bg-[#123024]/88 px-4 py-2 text-xs font-semibold text-[#b8f7dc] shadow-md"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Jogo instalado com sucesso!</span>
      </div>
    );
  }

  // Already running as an installed standalone PWA: hide button
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const instructions = getBrowserInstructions(browserKind);

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={installStatus === 'installing'}
        className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-[#f2cf88]/70 bg-[#2b1b11]/88 px-5 py-2.5 text-xs font-bold tracking-wider text-[#ffe7a8] uppercase shadow-[0_6px_20px_rgba(0,0,0,0.45)] backdrop-blur-xs transition-all duration-150 hover:border-[#ffe299] hover:bg-[#402818] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
      >
        {browserKind === 'ios-safari' ? (
          <Share className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Download className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{installStatus === 'installing' ? 'Instalando...' : 'INSTALAR JOGO'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-lg border border-[#e3bf78]/50 bg-[#1c1410] p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#fff5dc]">{instructions.title}</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar instruções"
                className="cursor-pointer rounded p-1 text-[#e8d5b8]/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inIframe && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-[#f5cf7a]/40 bg-[#3a2514]/65 px-3 py-2.5 text-xs leading-relaxed text-[#ffe6a8]">
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Você está em uma pré-visualização embutida (iframe). Os navegadores bloqueiam o popup automático de instalação aqui — abra o link direto do jogo em uma aba própria para instalar com 1 toque.
                </span>
              </div>
            )}

            <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#ebdcc2]">
              {instructions.steps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="font-mono-num shrink-0 font-bold text-[#f5cf7a]">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {installStatus === 'dismissed' && (
              <p className="mt-3 text-xs text-[#d9c39e]/80">
                Instalação cancelada anteriormente. Você pode tentar novamente pelas opções do navegador acima.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full cursor-pointer rounded-md border border-[#f2cf88]/60 bg-[#9e5f1e] py-2.5 text-sm font-semibold text-[#fff9eb] transition-colors hover:bg-[#b87126]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
