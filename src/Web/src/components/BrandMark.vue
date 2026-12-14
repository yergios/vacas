<template>
  <!-- Monochrome by design, for the footer's attribution: it inks itself with
       currentColor, so it stays legible in light and in dark without anyone having to
       maintain a second artwork per mode. The full-color variant is the favicon, in
       index.html and public/favicon.svg, and the header shows that file as the app's icon
       beside the deployment's name (docs/decisions/0031). Both are the same drawing: the
       shape is what carries the identity. -->
  <svg
    viewBox="0 0 32 32"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
    class="shrink-0"
  >
    <path d="M9.6 7.6Q6.5 6 6 1.5Q8.5 4.5 12.5 6.2Z" />
    <path d="M22.4 7.6Q25.5 6 26 1.5Q23.5 4.5 19.5 6.2Z" />
    <ellipse cx="5" cy="11.5" rx="3.5" ry="1.8" transform="rotate(-15 5 11.5)" />
    <ellipse cx="27" cy="11.5" rx="3.5" ry="1.8" transform="rotate(15 27 11.5)" />
    <!-- Left open at the chin, so no line crosses the muzzle drawn over it at reduced
         opacity. -->
    <path
      d="M9.5 21.1L8 12Q8 6 14 6H18Q24 6 24 12L22.5 21.1"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    />
    <path d="M9 10Q11 7.5 14 8.5Q15.5 11.5 12.5 13Q10 14 9.2 12.5Z" />
    <ellipse cx="16" cy="23" rx="7" ry="5" opacity="0.4" />
    <ellipse cx="13" cy="23.5" rx="1.3" ry="1.6" />
    <ellipse cx="19" cy="23.5" rx="1.3" ry="1.6" />
  </svg>
</template>
