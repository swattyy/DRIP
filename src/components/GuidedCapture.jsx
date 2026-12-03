import { useEffect, useRef, useState } from 'react';

// Guided capture: pick what the item is, line it up inside an outline of that shape, then
// optionally take a close-up of the tag/label so the AI can read the brand and style code.
export const CAPTURE_TYPES = [
  { key: 'shirt', label: 'Shirt / tee', category: 'top', outline: 'shirt' },
  { key: 'jacket', label: 'Jacket / hoodie', category: 'outerwear', outline: 'jacket' },
  { key: 'pants', label: 'Pants', category: 'bottom', outline: 'pants' },
  { key: 'shorts', label: 'Shorts', category: 'bottom', subcategory: 'shorts', outline: 'shorts' },
  { key: 'shoes', label: 'Shoes', category: 'shoes', outline: 'shoes' },
  { key: 'hat', label: 'Hat', category: 'accessory', subcategory: 'hat', outline: 'hat' },
  { key: 'watch', label: 'Watch', category: 'accessory', subcategory: 'watch', outline: 'watch' },
  { key: 'other', label: 'Something else', category: null, outline: 'other' },
];

// Outlines drawn in a 100x100 box. Shoes are a pair seen from above, as they're laid out for photos.
const OUTLINES = {
  shirt: ['M31 12 L42 8 Q50 15 58 8 L69 12 L89 27 L80 39 L71 32 L71 91 L29 91 L29 32 L20 39 L11 27 Z'],
  jacket: ['M33 9 L44 5 Q50 11 56 5 L67 9 L80 18 L93 79 L83 82 L72 38 L72 93 L28 93 L28 38 L17 82 L7 79 L20 18 Z', 'M50 11 L50 93'],
  pants: ['M30 5 L70 5 L75 95 L57 95 L50 33 L43 95 L25 95 Z', 'M30 12 L70 12'],
  shorts: ['M24 22 L76 22 L83 76 L57 80 L50 47 L43 80 L17 76 Z', 'M24 29 L76 29'],
  shoes: [
    'M33 10 Q42 10 43 22 L44 66 Q44 90 31 90 Q19 90 20 70 L22 24 Q24 10 33 10 Z',
    'M67 10 Q58 10 57 22 L56 66 Q56 90 69 90 Q81 90 80 70 L78 24 Q76 10 67 10 Z',
  ],
  hat: ['M20 62 Q20 28 50 26 Q80 28 80 62 Z', 'M12 63 Q50 72 92 63 Q94 70 88 72 Q50 84 14 72 Q8 70 12 63 Z', 'M50 26 L50 62'],
  watch: ['M42 3 L58 3 L58 33 L42 33 Z', 'M42 67 L58 67 L58 97 L42 97 Z', 'M50 34 A16 16 0 1 1 49.9 34 Z'],
  other: ['M18 14 Q12 14 12 20 L12 80 Q12 86 18 86 L82 86 Q88 86 88 80 L88 20 Q88 14 82 14 Z'],
  tag: ['M26 32 L74 32 L74 68 L26 68 Z', 'M20 26 L30 26 M20 26 L20 36', 'M80 26 L70 26 M80 26 L80 36', 'M20 74 L30 74 M20 74 L20 64', 'M80 74 L70 74 M80 74 L80 64'],
};

export function OutlineIcon({ shape, className }) {
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {(OUTLINES[shape] || OUTLINES.other).map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

export const cameraAvailable = () => !!(navigator.mediaDevices?.getUserMedia && window.isSecureContext);

// Capture exactly what's visible on screen (the video is cropped to fill it), at full camera resolution.
async function grabFrame(video) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const ew = video.clientWidth, eh = video.clientHeight;
  const scale = Math.max(ew / vw, eh / vh);
  const sw = Math.round(ew / scale), sh = Math.round(eh / scale);
  const sx = Math.round((vw - sw) / 2), sy = Math.round((vh - sh) / 2);
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  canvas.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  return { blob, url: URL.createObjectURL(blob) };
}

export default function GuidedCapture({ onCapture, onClose, onUsePhoneCamera, initialType }) {
  const [step, setStep] = useState(initialType ? 'photo' : 'type'); // type | photo | review | tag | tagReview
  const [type, setType] = useState(initialType || null);
  const [photo, setPhoto] = useState(null);
  const [tag, setTag] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [ready, setReady] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const live = step === 'photo' || step === 'tag';

  // Keep one camera stream for the whole session (no repeated permission prompts), attach it to the video.
  useEffect(() => {
    if (!live) return undefined;
    let cancelled = false;
    setReady(false);
    (async () => {
      try {
        if (!streamRef.current) {
          streamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 2560 } },
          });
        }
        if (cancelled || !videoRef.current) return;
        videoRef.current.srcObject = streamRef.current;
        await videoRef.current.play().catch(() => {});
        if (!cancelled) setReady(true);
      } catch (e) {
        setError(e?.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings, or use your phone’s camera app instead.'
          : 'The camera couldn’t start here. Use your phone’s camera app instead.');
      }
    })();
    return () => { cancelled = true; };
  }, [live]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  const pickType = (t) => {
    setType(t);
    setPhoto(null);
    setTag(null);
    setStep('photo');
  };

  const snap = async () => {
    if (!videoRef.current?.videoWidth) return;
    const shot = await grabFrame(videoRef.current);
    if (step === 'photo') { setPhoto(shot); setStep('review'); } else { setTag(shot); setStep('tagReview'); }
  };

  const finish = (tagShot) => {
    onCapture({ photo: photo.blob, tag: tagShot?.blob || null, type });
    setFlash(`${type.label} added`);
    setTimeout(() => setFlash(''), 1800);
    setPhoto(null);
    setTag(null);
    setStep('photo'); // straight on to the next item of the same type
  };

  const header = (
    <div className="gc-top">
      <button className="gc-link" onClick={step === 'type' ? onClose : () => setStep('type')}>
        {step === 'type' ? 'CLOSE' : (type ? `← ${type.label.toUpperCase()}` : '← BACK')}
      </button>
      <span className="gc-step">
        {step === 'type' && 'WHAT ARE YOU ADDING?'}
        {(step === 'photo' || step === 'review') && 'STEP 1 · THE ITEM'}
        {(step === 'tag' || step === 'tagReview') && 'STEP 2 · TAG (OPTIONAL)'}
      </span>
      <button className="gc-link" onClick={onClose}>DONE</button>
    </div>
  );

  if (error) {
    return (
      <div className="gc">
        {header}
        <div className="gc-error">
          <p>{error}</p>
          <button className="gc-primary" onClick={onUsePhoneCamera}>USE PHONE CAMERA</button>
          <button className="gc-link" onClick={onClose}>CANCEL</button>
        </div>
      </div>
    );
  }

  return (
    <div className="gc">
      {header}

      {step === 'type' && (
        <div className="gc-types">
          {CAPTURE_TYPES.map((t) => (
            <button key={t.key} className="gc-type" onClick={() => pickType(t)}>
              <OutlineIcon shape={t.outline} className="gc-type-icon" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      )}

      {live && (
        <div className="gc-camera">
          <video ref={videoRef} className="gc-video" playsInline muted autoPlay />
          <OutlineIcon shape={step === 'tag' ? 'tag' : type?.outline} className={`gc-outline${step === 'tag' ? ' tag' : ''}`} />
          <p className="gc-hint">
            {step === 'photo'
              ? 'Lay it flat on a plain floor or bed and fill the outline'
              : 'Get close to the tag, label or logo so the text is sharp'}
          </p>
          {!ready && <div className="gc-loading">Starting camera…</div>}
          {flash && <div className="gc-flash">{flash}</div>}
        </div>
      )}

      {(step === 'review' || step === 'tagReview') && (
        <div className="gc-camera">
          <img className="gc-video" src={(step === 'review' ? photo : tag)?.url} alt="" />
        </div>
      )}

      <div className="gc-bottom">
        {step === 'photo' && (
          <button className="gc-shutter" onClick={snap} disabled={!ready} aria-label="Take photo" />
        )}
        {step === 'review' && (
          <>
            <button className="gc-secondary" onClick={() => setStep('photo')}>RETAKE</button>
            <button className="gc-primary" onClick={() => setStep('tag')}>NEXT: TAG</button>
            <button className="gc-link" onClick={() => finish(null)}>SKIP TAG</button>
          </>
        )}
        {step === 'tag' && (
          <>
            <button className="gc-link" onClick={() => finish(null)}>SKIP</button>
            <button className="gc-shutter" onClick={snap} disabled={!ready} aria-label="Take tag photo" />
            <span className="gc-spacer" />
          </>
        )}
        {step === 'tagReview' && (
          <>
            <button className="gc-secondary" onClick={() => setStep('tag')}>RETAKE</button>
            <button className="gc-primary" onClick={() => finish(tag)}>ADD ITEM</button>
          </>
        )}
      </div>
    </div>
  );
}
