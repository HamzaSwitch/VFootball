# VFootball Design System

**Version:** 1.0.0
**Last Updated:** 2025-11-06

---

## Overview

This folder contains the **complete VFootball brand identity** used across all applications:
- `frontend-user` (Public-facing match streaming app)
- `frontend-admin` (Admin dashboard)

**DO NOT modify any values** without team approval. This ensures 100% brand consistency.

---

## File Structure

```
shared-branding/
├── vfootball-design-system.css    # Complete design tokens
├── logo.svg                        # V logo (coming soon)
└── README.md                       # This file
```

---

## Design Tokens Included

### 🎨 Colors
- **Brand Colors:** Primary Red (#dc2626), Accent Red (#df2946), Green, Blue
- **Dark Theme:** 10 background/text/border colors
- **Light Theme:** 10 background/text/border colors
- **Status Colors:** Live, Finished, Scheduled
- **League Colors:** Premier League, La Liga, Bundesliga, Serie A, Ligue 1

### 📏 Spacing
- **Base Units:** 0.25rem to 3rem (4px to 48px)
- **Component Spacing:** Header padding, card padding, gaps
- **Exact pixels matched** from current frontend

### 📝 Typography
- **Font Family:** System font stack (same as current)
- **Sizes:** 12px to 32px (xs to 3xl)
- **Weights:** 400, 500, 600, 700
- **Line Heights:** 1, 1.25, 1.5, 1.75

### 🔲 Border Radius
- **Sizes:** 0, 4px, 6px, 8px, 12px, 16px, 50%
- **Component-Specific:** Logo (8px), Button (6px), Card (12px)

### 🌑 Shadows
- **6 Shadow Levels:** sm, md, lg, xl, 2xl
- **Brand Shadows:** Red shadow, Green shadow (for hover effects)

### 📐 Dimensions
- **Header Height:** 60px (exact)
- **Max Width:** 1440px (exact)
- **Sidebar Widths:** 280px, 300px (exact)
- **Icon Sizes:** 14px, 16px, 20px, 24px, 32px
- **Logo Sizes:** All team/league logo dimensions

### ⏱️ Animations
- **Durations:** 0.1s (fast), 0.2s (normal), 0.3s (slow)
- **Transitions:** Pre-configured for all effects
- **Animations:** Pulse, slideIn, spin, fadeIn

### 🎯 Z-Index
- **Layering System:** Base (1) to Tooltip (9999)
- **Exact values** for header, modals, notifications

---

## Usage

### In frontend-user

```jsx
// src/index.js or src/App.js
import '../shared-branding/vfootball-design-system.css';
import './styles/globals.css'; // Your app-specific styles
```

### In frontend-admin

```jsx
// src/index.js or src/App.js
import '../shared-branding/vfootball-design-system.css';
import './styles/admin.css'; // Admin-specific layout
```

---

## Component Examples

### Header (100% Matching)

```jsx
function Header() {
  return (
    <header className="vf-header">
      <div className="vf-header-content">
        <div className="vf-logo">
          <div className="vf-logo-icon">V</div>
          <span className="vf-logo-text">VFootball</span>
        </div>

        <button className="vf-theme-toggle">
          <span className="vf-theme-icon">☀️</span>
        </button>
      </div>
    </header>
  );
}
```

**Result:** Exact same header in both apps (60px height, same logo, same hover effects)

### Card (100% Matching)

```jsx
<div className="vf-card">
  <h3 className="vf-text-lg vf-font-semibold vf-mb-4">
    System Stats
  </h3>
  <p className="vf-text-sm vf-text-secondary">
    Content here...
  </p>
</div>
```

**Result:** Same card style, padding (24px), border radius (12px), hover effect

### Button (100% Matching)

```jsx
<button className="vf-btn vf-btn-primary">
  Refresh Matches
</button>
```

**Result:** Same red (#df2946), same hover shadow, same translateY(-1px)

---

## CSS Variables Usage

### In Component CSS

```css
/* Match exactly */
.custom-sidebar {
  background: var(--vf-bg-card);
  padding: var(--vf-card-padding);
  border-radius: var(--vf-card-radius);
  border: 1px solid var(--vf-border-subtle);
}

.custom-button:hover {
  background: var(--vf-accent-red);
  box-shadow: var(--vf-shadow-red);
  transform: translateY(-1px);
}
```

### Utility Classes

```jsx
<div className="vf-card vf-p-6 vf-rounded-lg vf-mb-4">
  <h2 className="vf-text-xl vf-font-bold vf-mb-2">Title</h2>
  <p className="vf-text-sm vf-text-secondary">Description</p>
</div>
```

---

## Brand Rules (DO NOT BREAK)

### ✅ ALWAYS Match These Exactly:

1. **Colors:** Use exact hex values (`#df2946`, `#dc2626`, etc.)
2. **Spacing:** Use CSS variables (`var(--vf-space-4)`)
3. **Border Radius:** Use predefined values (`var(--vf-card-radius)`)
4. **Shadows:** Use brand shadows (`var(--vf-shadow-red)`)
5. **Transitions:** Use standard duration (`var(--vf-transition)`)
6. **Header Height:** Exactly 60px (`var(--vf-header-height)`)
7. **Max Width:** Exactly 1440px (`var(--vf-max-width)`)
8. **Logo Size:** Exactly 32×32px (`var(--vf-logo-size)`)
9. **Hover Effects:** `translateY(-1px)` with shadow
10. **Theme Toggle:** Rotate 20deg + scale 1.1 on hover

### ❌ NEVER Do These:

1. **Don't hardcode colors:** ~~`background: #ff0000`~~ ❌
   **Use:** `background: var(--vf-accent-red)` ✅

2. **Don't use random spacing:** ~~`padding: 23px`~~ ❌
   **Use:** `padding: var(--vf-card-padding)` ✅

3. **Don't create custom shadows:** ~~`box-shadow: 0 2px 8px rgba(0,0,0,0.2)`~~ ❌
   **Use:** `box-shadow: var(--vf-shadow-md)` ✅

4. **Don't use different transitions:** ~~`transition: all 0.5s linear`~~ ❌
   **Use:** `transition: var(--vf-transition)` ✅

5. **Don't override brand animations:** Keep pulse, slideIn, spin exact

---

## Adding New Components

When creating new components, follow this process:

1. **Check existing tokens** - Can you use existing variables?
2. **Use utility classes** - Combine `vf-card`, `vf-p-4`, etc.
3. **Match patterns** - Copy hover effects from existing components
4. **Test in both themes** - Switch dark/light to verify
5. **Get approval** - If you need new tokens, request team review

---

## Theme Switching

Both apps use the same theme system:

```jsx
// ThemeContext (shared between apps)
const [theme, setTheme] = useState('dark');

useEffect(() => {
  document.documentElement.setAttribute('data-theme', theme);
}, [theme]);
```

**Result:** Instant theme switching with 0.3s smooth transitions

---

## Responsive Design

All breakpoints are standardized:

- **480px:** Mobile phones
- **640px:** Large phones
- **768px:** Tablets
- **1024px:** Small desktops
- **1200px:** Large desktops

Use the same breakpoints in both apps for consistency.

---

## Quality Checklist

Before committing code, verify:

- [ ] Used CSS variables (not hardcoded values)
- [ ] Tested in dark theme
- [ ] Tested in light theme
- [ ] Hover effects match existing patterns
- [ ] Spacing matches design system
- [ ] No custom colors outside brand palette
- [ ] Animations use standard durations
- [ ] Responsive breakpoints match standard
- [ ] Z-index values from design system
- [ ] No `!important` overrides (unless absolutely necessary)

---

## Support

Questions about the design system? Check:

1. This README
2. `vfootball-design-system.css` comments
3. Existing components in `frontend-user`
4. Team design lead

---

**Remember:** This design system ensures VFootball looks professional and consistent everywhere. Every pixel matters! 🎨
