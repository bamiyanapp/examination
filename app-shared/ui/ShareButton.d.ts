// dev-standardsの共有部品 ShareButton.jsx の型宣言（examination#1260）。
// ShareButton.jsx は、renderModal を、コメントでは任意としているが、JSの分割代入に既定値が無いため、TypeScriptが必須と推定し、
// 呼び出す側（UserMenu.tsx）の型検査（tsc -b）が失敗する（dev-standards v2.219.0）。参照側で、任意と宣言して吸収する。
// ShareButton.jsx と同じ場所へ、symlinkで置く（"./ShareButton.jsx" のimportは、同名の .d.ts を先に解決する。SharedAppShell.d.ts と同じ仕組み）
import type { ReactElement } from "react";

export interface ShareModalProps {
  label: string;
  shareUrl: string;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
}

export interface ShareButtonProps {
  label?: string;
  className?: string;
  getUrl?: () => string;
  renderModal?: (props: ShareModalProps) => ReactElement | null;
}

export default function ShareButton(props: ShareButtonProps): ReactElement;
