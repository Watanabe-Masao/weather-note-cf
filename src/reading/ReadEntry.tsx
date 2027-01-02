// 空の読みものへの入口の 1 行（絵・小さい字・題・読む目安の分）。暦の「もっと知る」の並びと、話の中・話の終わりで同じ形を使う（1/2 渡辺さん「同じ形に揃えましょう」）。
import { Button } from "../ui/kit";
import "./readEntry.css";

export function ReadEntry({ kicker, title, minutes, art, className, onClick }: { kicker: string; title: string; minutes: number; art: string; className?: string; onClick: () => void }) {
  return (
    <Button kind="quiet" className={className ? `nw-read ${className}` : "nw-read"} aria-haspopup="dialog" onClick={onClick}>
      <img className="nw-read-thumb" src={art} alt="" width={64} height={64} loading="lazy" decoding="async" />
      <span className="nw-read-text">
        <span className="nw-read-kicker">{kicker}</span>
        <span className="nw-read-title">{title}</span>
        <span className="nw-read-meta">約 {minutes} 分の読みもの</span>
      </span>
      <span className="nw-read-go" aria-hidden>
        ›
      </span>
    </Button>
  );
}
