// next/image for a scene: a plain img.
export default function Image({ src, fill: _f, priority: _p, quality: _q, placeholder: _ph, blurDataURL: _b, ...rest }: Record<string, any>) {
  return <img src={typeof src === "string" ? src : src?.src} {...rest} />;
}
