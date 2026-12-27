# Tasks

## 1. Links

- [x] 1.1 Add an install link below the sign-in button in `src/app/login/page.tsx` (`install.title`) and next to Privacy in `src/components/ui/footer.tsx` (`install.menu`). Both are hidden under `(display-mode: standalone)` with CSS alone, so no client code is needed. Verify: `e2e/install.spec.ts` follows both links to `/install` while signed out, and checks that both are hidden when standalone is emulated.
