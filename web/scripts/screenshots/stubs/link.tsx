import { forwardRef } from 'react';

const Link = forwardRef<HTMLAnchorElement, any>(({ href, children, ...props }, ref) => (
  <a href={href} ref={ref} {...props}>
    {children}
  </a>
));

Link.displayName = 'Link';

export default Link;
