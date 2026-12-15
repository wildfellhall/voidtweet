import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import { getImageBlob } from './media';
import type { AttachedImage } from './journal';

export function LocalImage({ image, className = '' }: { image: AttachedImage; className?: string }) {
  const [source, setSource] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let url = '';
    setSource(''); setError(false);
    getImageBlob(image.id).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob); setSource(url);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [image.id]);
  if (error) return <span className="image-unavailable"><ImageOff size={24}/>Image unavailable</span>;
  if (!source) return <span className="image-loading" aria-label="Loading image"/>;
  return <img className={className} src={source} alt={image.alt || `Attached image: ${image.name}`} width={image.width} height={image.height} onError={() => setError(true)}/>;
}

export function MediaGrid({ images, onOpen, onRemove, onAlt }: {
  images: AttachedImage[];
  onOpen?: (index: number) => void;
  onRemove?: (id: string) => void;
  onAlt?: (image: AttachedImage) => void;
}) {
  if (!images.length) return null;
  return <div className={`media-grid media-count-${images.length} ${onRemove ? 'draft-media' : ''}`}>
    {images.map((image, index) => <div className="media-tile" key={image.id}>
      {onOpen ? <button className="media-open" aria-label={`Open image ${index + 1}${image.alt ? `: ${image.alt}` : ''}`} onClick={() => onOpen(index)}><LocalImage image={image}/></button> : <LocalImage image={image}/>}
      {onRemove && <button className="media-remove" aria-label={`Remove image ${index + 1}`} onClick={() => onRemove(image.id)}><X size={18}/></button>}
      {onAlt && (onRemove || image.alt) && <button className="alt-badge" aria-label={`${onRemove ? 'Edit' : 'Read'} description for image ${index + 1}`} onClick={() => onAlt(image)}>{image.alt ? 'ALT' : '+ ALT'}</button>}
      {image.type === 'image/gif' && <span className="gif-badge">GIF</span>}
    </div>)}
  </div>;
}

export function ImageViewer({ images, index, onChange }: { images: AttachedImage[]; index: number; onChange: (index: number) => void }) {
  const image = images[index];
  if (!image) return null;
  return <div className="image-viewer">
    <div className="viewer-image"><LocalImage image={image}/></div>
    <div className="viewer-caption">
      <button className="icon-button" aria-label="Previous image" disabled={index === 0} onClick={() => onChange(index - 1)}><ChevronLeft size={24}/></button>
      <span aria-live="polite">{index + 1} / {images.length}</span>
      <button className="icon-button" aria-label="Next image" disabled={index === images.length - 1} onClick={() => onChange(index + 1)}><ChevronRight size={24}/></button>
    </div>
    {image.alt && <p className="viewer-alt">{image.alt}</p>}
  </div>;
}
