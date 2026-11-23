# Pemetaan elemen UI ke shadcn/ui

Sumber: dokumentasi resmi shadcn/ui (Radix), dicek via Firecrawl dan Tavily pada 2026-11-22.

## Prinsip

- `ul`, `ol`, `li` adalah HTML semantik. Tidak diganti dengan komponen buatan sendiri. shadcn memakainya di dalam `BreadcrumbList` (`ol`) dan `SidebarMenu` (`ul`).
- Tidak ada komponen bernama "Navbar" di shadcn. Navbar disusun dari `header` + `Button`/link; untuk navigasi situs pakai `NavigationMenu`; untuk shell aplikasi pakai `Sidebar`.
- Satu fungsi, satu komponen: `Select` untuk pilihan form, `DropdownMenu` untuk aksi, `Combobox` untuk pencarian, `Menubar` untuk menu bar, `ContextMenu` untuk klik kanan.

## Peta

| Kebutuhan          | Komponen shadcn                                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar            | `Sidebar`, `SidebarProvider`, `SidebarHeader`, `SidebarContent`, `SidebarMenu`, `SidebarMenuItem`, `SidebarMenuButton`, `SidebarMenuBadge`                           |
| Navbar             | komposisi `header` + `Button` + `NavigationMenu` (opsional)                                                                                                          |
| Menu               | `DropdownMenu`, `Menubar`, `ContextMenu`, `NavigationMenu`                                                                                                           |
| Breadcrumb         | `Breadcrumb`, `BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbPage`, `BreadcrumbSeparator`, `BreadcrumbEllipsis`                                    |
| Toast              | `Sonner` (`Toaster` + `toast`). Ini pengganti `Toast`/`Toaster` lama.                                                                                                |
| Kalender / tanggal | `Calendar` + `Popover`; untuk input lengkap: `DatePicker`                                                                                                            |
| Tabel              | `Table*` untuk markup; pola **Data Table** (TanStack Table + `Table`) untuk sorting/filter                                                                           |
| Dialog             | `Dialog`, `AlertDialog`, `Sheet`/`Drawer` untuk panel samping                                                                                                        |
| Dropdown           | `Select` (form), `DropdownMenu` (aksi), `Combobox` (pencarian)                                                                                                       |
| Avatar             | `Avatar`, `AvatarImage`, `AvatarFallback`                                                                                                                            |
| Input group        | `InputGroup`, `InputGroupInput`, `InputGroupAddon`, `InputGroupButton`                                                                                               |
| Badge              | `Badge`                                                                                                                                                              |
| Lainnya            | `Empty`, `Item`, `Field`, `Spinner`, `Kbd`, `ButtonGroup`, `Pagination`, `Command`, `Chart`, `Carousel`, `Resizable`, `Progress`, `Separator`, `Skeleton`, `Tooltip` |

## Kondisi proyek

- Sudah ada sebelum sesi ini: accordion, alert, avatar, badge, breadcrumb, button, card, checkbox, dialog, dropdown-menu, input, label, popover, progress, scroll-area, select, separator, sheet, sidebar, skeleton, slider, switch, table, tabs, textarea, toast lama, toaster lama, toggle, toggle-group, tooltip.
- Di-install sesi ini: `sonner`, `input-group`, `calendar`, `menubar`, `navigation-menu`, `empty`, `field`, `spinner`, `button-group`, `pagination`, `combobox` (plus dependensi).
- `date-picker` tidak tersedia di registry Radix yang dipakai; gunakan `Calendar` + `Popover` bila diperlukan.
- `src/hooks/use-toast.ts` sekarang menjadi adapter tipis ke `toast` dari Sonner; `src/component/ui/toaster.tsx` hanya re-export `Toaster` dari `sonner.tsx` untuk kompatibilitas.
- Navbar existing sudah memakai `Button`, `Avatar`, `DropdownMenu`; sesuai aturan shadcn, tidak perlu komponen "Navbar" khusus.
