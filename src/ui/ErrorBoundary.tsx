// 画面が落ちたときの受け皿（11/29 レビュー）：描画中の例外で画面が真っ白にならないように、短い案内と「もう一度」を出す。
// 起きたことは端末のエラーとしてサーバーに数える（/api/client-error、worker/src/clientErrors.ts）。
import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportClientError } from "../clientErrors";
import { Button } from "./kit";

type Props = { children: ReactNode; place?: string };
type State = { failed: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    const where = (info.componentStack ?? "").trim().split("\n")[0]?.trim() ?? "";
    reportClientError("render", this.props.place ?? "app", `${error.name}: ${error.message} ${where}`);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-failed" role="alert">
        <p className="app-failed-title">画面を表示できませんでした。</p>
        <p className="app-failed-text">保存した記録は消えていません。もう一度表示するか、アプリを開き直してください。</p>
        <div className="app-failed-actions">
          <Button kind="primary" onClick={() => this.setState({ failed: false })}>
            もう一度表示する
          </Button>
          <Button onClick={() => location.reload()}>開き直す</Button>
        </div>
      </div>
    );
  }
}
