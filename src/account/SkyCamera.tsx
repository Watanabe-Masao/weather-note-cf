// 空の写真を「アプリで撮る」（2026-11-29、#537。渡辺さん「RAW は見送り、アプリの中で撮る」。見本：アプリで撮る 見本）。
// 画面いっぱいのカメラ。シャッターを押した瞬間の向き（方位・仰角・傾き）・時刻・位置を写真と組にして返す。
//   - 写真：ImageCapture.takePhoto があれば静止画（iPhone 14 で 3024×4032）。無ければ映像の 1 コマ。
//   - 向き：useSkyLook（端末を立てて地平線の方へ向けている間にコンパスとの差を測り、見上げてもジャイロで方位を出す）。
//     真北にそろえた値が来る。精度（iPhone の webkitCompassAccuracy）は別に読む。
//   - ズームは開いたとき 0.5×（超広角、渡辺さん 11/29「0.5でお願いします」）。端末が選べなければそのまま。
//   - アプリを切り替えて戻ると、iPhone ではカメラが切れて映像が小さく落ちる（診断 0.5）。戻ったとき・撮る前に確かめて開き直す。
//   - 位置は撮った瞬間の現在地を 0.01 度（約 1 km）に丸めて返す。細かい位置はこの部品の外に出さない。
// 写真の中の情報（露出・ISO・レンズ）は、呼んだ側が readExif で読む（送る前に描き直して落とす。photos.ts）。

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { magneticDeclination } from "../../shared/skyLook";
import { useSkyLook } from "../ui/useSkyLook";
import { Button, Chip } from "../ui/kit";
import { compass16 } from "./exif";

const KOCHI = { lat: 33.5667, lon: 133.5483 };
const ZOOMS = [0.5, 1, 2];
const round2 = (v: number) => Math.round(v * 100) / 100;
const norm = (d: number) => ((d % 360) + 360) % 360;

export interface Shot {
  file: File;
  /** シャッターを押した時刻（端末の時計） */
  takenAt: string;
  /** 真北にそろえた方位（°）。分からなければ null */
  azimuth: number | null;
  /** 方位を出すのに使った偏角（西を正）。磁北の元の値 = azimuth + declination */
  declination: number;
  elevation: number | null;
  roll: number | null;
  /** 方位の精度（°）。端末が知らせなければ null */
  accuracy: number | null;
  /** 地平線の方へ向けてコンパスとの差を測れていたか */
  calibrated: boolean;
  zoom: number | null;
  /** 0.01 度に丸めた現在地 */
  place: { lat: number; lon: number } | null;
  method: "takePhoto" | "frame";
}

type Track = Omit<MediaStreamTrack, "getCapabilities"> & { getCapabilities?: () => { zoom?: { min: number; max: number } } };
type Capture = { takePhoto(): Promise<Blob> };

export function SkyCamera({ onShot, onClose }: { onShot: (s: Shot) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const track = useRef<Track | null>(null);
  const capture = useRef<Capture | null>(null);
  const openShort = useRef(0);
  const geo = useRef<GeolocationPosition | null>(null);
  const accuracy = useRef<number | null>(null);
  const [state, setState] = useState<"opening" | "on" | "denied" | "unsupported" | "reconnecting">("opening");
  const [zoom, setZoom] = useState<number | null>(null);
  const [zooms, setZooms] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [place, setPlace] = useState<{ lat: number; lon: number } | null>(null);
  const decl = magneticDeclination((place ?? KOCHI).lat, (place ?? KOCHI).lon);
  const look = useSkyLook(decl, 0);

  const setZoomTo = useCallback(async (z: number) => {
    const t = track.current;
    if (!t) return;
    try {
      await t.applyConstraints({ advanced: [{ zoom: z } as MediaTrackConstraintSet] });
      setZoom(((t.getSettings() as MediaTrackSettings & { zoom?: number }).zoom ?? z) as number);
    } catch {
      /* 選べない端末はそのまま */
    }
  }, []);

  const open = useCallback(async () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } }, audio: false });
    stream.current = s;
    const t = s.getVideoTracks()[0] as Track;
    track.current = t;
    if (video.current) video.current.srcObject = s;
    const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => Capture }).ImageCapture;
    capture.current = IC ? new IC(t as unknown as MediaStreamTrack) : null;
    const st = t.getSettings();
    if (st.width && st.height) openShort.current = Math.max(openShort.current, Math.min(st.width, st.height));
    const z = t.getCapabilities?.().zoom;
    const can = z ? ZOOMS.filter((v) => v >= z.min - 1e-6 && v <= z.max + 1e-6) : [];
    setZooms(can);
    if (can.includes(0.5)) await setZoomTo(0.5);
    else setZoom((st as MediaTrackSettings & { zoom?: number }).zoom ?? null);
  }, [setZoomTo]);

  /** 切れている・映像が開いたときの半分より小さく落ちている（診断 0.5 と同じ見方）。 */
  const broken = () => {
    const t = track.current;
    if (!t) return true;
    if (t.readyState !== "live" || t.muted) return true;
    const st = t.getSettings();
    return !!(openShort.current && st.width && st.height && Math.min(st.width, st.height) < openShort.current / 2);
  };

  useEffect(() => {
    let gone = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("unsupported");
      try {
        await open();
        if (!gone) setState("on");
      } catch (e) {
        if (!gone) setState(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "unsupported");
      }
    })();
    const watch = navigator.geolocation?.watchPosition(
      (p) => {
        geo.current = p;
        setPlace({ lat: round2(p.coords.latitude), lon: round2(p.coords.longitude) });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    const onOri = (ev: Event) => {
      const a = (ev as DeviceOrientationEvent & { webkitCompassAccuracy?: number }).webkitCompassAccuracy;
      if (typeof a === "number") accuracy.current = a;
    };
    window.addEventListener("deviceorientation", onOri);
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || !broken()) return;
      setState("reconnecting");
      try {
        await open();
        setState("on");
      } catch {
        setState("unsupported");
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      if (watch != null) navigator.geolocation.clearWatch(watch);
      window.removeEventListener("deviceorientation", onOri);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // 向きのセンサーは押した操作の中で許可を求める（iPhone）。開いた「撮る」ボタンの操作で始めてもらう。
  const startLook = look.start;
  useEffect(() => {
    void startLook();
  }, [startLook]);

  const shoot = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    // 押した瞬間の向き・時刻・位置を先に固める
    const l = look.look;
    const at = new Date().toISOString();
    const acc = accuracy.current;
    const cal = look.calibrated;
    const p = geo.current ? { lat: round2(geo.current.coords.latitude), lon: round2(geo.current.coords.longitude) } : null;
    const d = magneticDeclination((p ?? KOCHI).lat, (p ?? KOCHI).lon);
    setFlash(true);
    setTimeout(() => setFlash(false), 120);
    try {
      if (broken()) {
        setState("reconnecting");
        await open();
        setState("on");
        await new Promise((ok) => setTimeout(ok, 500));
      }
      let blob: Blob | null = null;
      let method: Shot["method"] = "takePhoto";
      if (capture.current) blob = await capture.current.takePhoto().catch(() => null);
      if (!blob) {
        const v = video.current!;
        const c = document.createElement("canvas");
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext("2d")!.drawImage(v, 0, 0);
        blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.95));
        method = "frame";
      }
      if (!blob) throw new Error("写真にできませんでした。もう一度押してください。");
      onShot({
        file: new File([blob], "sky.jpg", { type: blob.type || "image/jpeg", lastModified: Date.parse(at) }),
        takenAt: at,
        azimuth: l ? Math.round(norm(l.azimuth) * 10) / 10 : null,
        declination: d,
        elevation: l ? Math.round(l.altitude * 10) / 10 : null,
        roll: l ? Math.round(l.roll * 10) / 10 : null,
        accuracy: acc,
        calibrated: cal,
        zoom,
        place: p,
        method,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const l = look.look;
  const tilt = l ? Math.round(l.roll) : null;
  const level = tilt != null && Math.abs(tilt) <= 3;
  const low = (accuracy.current != null && accuracy.current > 15) || (look.state === "on" && !look.calibrated);

  return createPortal(
    <div className="sc" role="dialog" aria-modal="true" aria-label="空を撮る">
      <video ref={video} className="sc-video" playsInline muted autoPlay />
      <div className={`sc-flash${flash ? " on" : ""}`} aria-hidden="true" />
      <div className="sc-hud" role="status">
        {state === "denied" ? (
          <p className="warn">カメラを使う許可がありません。iPhone は 設定 → アプリ → Safari →「カメラ」で許可してください。</p>
        ) : state === "unsupported" ? (
          <p className="warn">この端末では、アプリの中でカメラを使えません。「写真を選ぶ」をお使いください。</p>
        ) : state === "reconnecting" ? (
          <p>カメラをつなぎ直しています…</p>
        ) : look.state === "denied" ? (
          <p className="warn">向きのセンサーの許可がないので、方位を記録できません（あとで手で直せます）。</p>
        ) : l ? (
          <>
            <p className="sc-big">
              {compass16(l.azimuth)} {Math.round(norm(l.azimuth))}°<small>（真北）</small>
              <span>仰角 {Math.round(l.altitude)}°</span>
              <span>傾き {tilt}°</span>
            </p>
            {!look.calibrated ? (
              <p className="warn">一度、端末を立てて地平線の方へ向けてください（方位を合わせます）</p>
            ) : low ? (
              <p className="warn">方位の精度が低め{accuracy.current != null ? `（±${Math.round(accuracy.current)}°）` : ""}。8 の字に振ると良くなることがあります</p>
            ) : null}
          </>
        ) : (
          <p>向きのセンサーを待っています…</p>
        )}
      </div>
      {l && <div className={`sc-level${level ? " ok" : ""}`} style={{ transform: `rotate(${-(tilt ?? 0)}deg)` }} aria-hidden="true" />}
      <div className="sc-ctl">
        {zooms.length > 1 && (
          <div className="sc-zooms" role="group" aria-label="ズーム">
            {zooms.map((z) => (
              <Chip key={z} on={zoom != null && Math.abs(zoom - z) < 0.01} onClick={() => void setZoomTo(z)}>
                {z}×
              </Chip>
            ))}
          </div>
        )}
        {error ? <p className="warn">{error}</p> : null}
        <div className="sc-row">
          <Button kind="quiet" onClick={onClose}>
            やめる
          </Button>
          <button type="button" className="sc-shutter" aria-label="撮る" disabled={state !== "on" || busy} onClick={() => void shoot()} />
          <span className="sc-side" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
