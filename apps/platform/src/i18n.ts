import { createFrontendI18n, type Resource } from "@repo/i18n";

const resources = {
  en: {
    common: {
      language: {
        label: "Language",
        options: {
          en: "English",
          id: "Bahasa Indonesia",
        },
      },
      theme: {
        label: "Theme",
        options: {
          dark: "Dark",
          light: "Light",
          system: "System",
        },
      },
      nav: {
        brand: "Platform",
        dashboard: "Dashboard",
        login: "Login",
        profile: "Edit profile",
      },
      landing: {
        banner: {
          lead: "Testnet simulation.",
          body: "mUSD has no monetary value and records here grant no legal rights.",
        },
        nav: {
          assets: "Assets",
          transparency: "Transparency",
          signIn: "Sign in",
        },
        hero: {
          title: "Fund what your cooperative uses every day.",
          lede: "Browse open campaigns, contribute mUSD from your own wallet, and track every document and distribution on chain.",
          browseCta: "Browse campaigns",
          howCta: "How it works",
          imageAlt: "Members working in a cooperative production facility",
          stats: {
            contributed: "mUSD contributed",
            funded: "assets funded",
            members: "active members",
          },
        },
        campaigns: {
          title: "Campaigns",
          status: {
            funding: "Funding",
            active: "Active",
            failed: "Failed",
          },
        },
        participate: {
          title: "Participating takes four transactions.",
          lede: "Everything is signed from your own wallet. The platform never holds your tokens or your keys.",
          steps: {
            register: {
              title: "Connect a wallet and get registered",
              body: "A cooperative administrator registers your wallet as an active member.",
            },
            faucet: {
              title: "Claim demo tokens",
              body: "The mUSD faucet issues 10,000 tokens per day for testing.",
            },
            contribute: {
              title: "Approve and contribute",
              body: "Approve the pool to spend your mUSD, then contribute to any open campaign.",
            },
            claim: {
              title: "Claim your revenue share",
              body: "When the asset earns, claim your proportional share whenever you like. It never expires.",
            },
          },
        },
        footer: {
          chain: "Chain ID {{chainId}}",
          pendingDeployment: "Contracts pending testnet deployment",
          disclaimer:
            "KopAsset is an educational simulation. mUSD is a valueless demo token. Records on this platform do not constitute legal cooperative membership, securities, ownership of any asset, or a right to real income. All revenue figures are simulated for demonstration.",
        },
      },
      transparency: {
        title: "Verify everything yourself.",
        lede: "All three contracts will be verified on the block explorer. Read the source, replay the events, audit the accounting. No trust in this website required.",
        chain: "Chain ID {{chainId}}",
        roles: {
          mockUsd: "Six-decimal ERC-20 demo token with a rate-limited faucet",
          registry: "Member eligibility, stored as salted identifier hashes",
          assetPool: "Campaign state machine, refunds, revenue accounting, claims",
        },
        notDeployed: "Not deployed yet",
        viewSource: "View verified source",
        verifyNote:
          "Contract addresses appear here with explorer links once the public testnet release is deployed.",
      },
      sidebar: {
        workspace: "Workspace",
      },
      auth: {
        login: {
          title: "Platform login",
          email: "Email",
          password: "Password",
          submit: "Login",
          pending: "Logging in...",
          createAccount: "Create a user account",
          fallbackError: "Authentication failed.",
        },
        register: {
          title: "Create user account",
          name: "Name",
          email: "Email",
          password: "Password",
          submit: "Register",
          pending: "Creating...",
          loginLink: "Already have an account?",
          fallbackError: "Registration failed.",
        },
      },
      dashboard: {
        accountActive: "Active account",
        accountCard: {
          description: "Basic account metadata for this workspace.",
          title: "Account details",
        },
        title: "Platform dashboard",
        description: "Review your account status and keep your profile ready for user-facing work.",
        editProfile: "Edit profile",
        emailUnverified: "Email unverified",
        emailVerified: "Email verified",
        eyebrow: "Account overview",
        joined: "Joined",
        lastUpdated: "Last updated",
        profileCard: {
          description: "This is the profile other product surfaces can use.",
          title: "Profile",
        },
        session: "Session",
        email: "Email",
        logout: "Logout",
        logoutPending: "Logging out...",
        logoutFallbackError: "Failed to log out.",
        userId: "User ID",
      },
      profile: {
        description: "Update the display details tied to your user account.",
        eyebrow: "Profile settings",
        form: {
          cancel: "Cancel",
          description: "Name is required. Avatar image is optional and must be a public URL.",
          fallbackError: "Failed to save profile.",
          image: "Avatar URL",
          imageDescription: "Leave empty to remove the avatar image.",
          imageInvalid: "Enter a valid http or https image URL.",
          name: "Display name",
          nameDescription: "Use the name people should recognize in the product.",
          nameRequired: "Display name is required.",
          nameTooLong: "Display name must be 100 characters or fewer.",
          save: "Save profile",
          saved: "Profile saved.",
          saving: "Saving...",
          title: "Edit profile",
        },
        preview: {
          description: "A quick check before saving your changes.",
          title: "Preview",
        },
        title: "Edit profile",
      },
    },
  },
  id: {
    common: {
      language: {
        label: "Bahasa",
        options: {
          en: "English",
          id: "Bahasa Indonesia",
        },
      },
      theme: {
        label: "Tema",
        options: {
          dark: "Gelap",
          light: "Terang",
          system: "Sistem",
        },
      },
      nav: {
        brand: "Platform",
        dashboard: "Dasbor",
        login: "Masuk",
        profile: "Edit profil",
      },
      sidebar: {
        workspace: "Workspace",
      },
      auth: {
        login: {
          title: "Masuk Platform",
          email: "Email",
          password: "Kata sandi",
          submit: "Masuk",
          pending: "Sedang masuk...",
          createAccount: "Buat akun pengguna",
          fallbackError: "Autentikasi gagal.",
        },
        register: {
          title: "Buat akun pengguna",
          name: "Nama",
          email: "Email",
          password: "Kata sandi",
          submit: "Daftar",
          pending: "Membuat...",
          loginLink: "Sudah punya akun?",
          fallbackError: "Pendaftaran gagal.",
        },
      },
      dashboard: {
        accountActive: "Akun aktif",
        accountCard: {
          description: "Metadata dasar akun untuk workspace ini.",
          title: "Detail akun",
        },
        title: "Dasbor platform",
        description: "Tinjau status akun dan jaga profil tetap siap untuk penggunaan produk.",
        editProfile: "Edit profil",
        emailUnverified: "Email belum diverifikasi",
        emailVerified: "Email terverifikasi",
        eyebrow: "Ringkasan akun",
        joined: "Bergabung",
        lastUpdated: "Terakhir diperbarui",
        profileCard: {
          description: "Profil ini dapat digunakan oleh permukaan produk lain.",
          title: "Profil",
        },
        session: "Sesi",
        email: "Email",
        logout: "Keluar",
        logoutPending: "Sedang keluar...",
        logoutFallbackError: "Gagal keluar.",
        userId: "ID pengguna",
      },
      profile: {
        description: "Perbarui detail tampilan yang terhubung ke akun pengguna.",
        eyebrow: "Pengaturan profil",
        form: {
          cancel: "Batal",
          description: "Nama wajib diisi. Gambar avatar opsional dan harus berupa URL publik.",
          fallbackError: "Gagal menyimpan profil.",
          image: "URL avatar",
          imageDescription: "Kosongkan untuk menghapus gambar avatar.",
          imageInvalid: "Masukkan URL gambar http atau https yang valid.",
          name: "Nama tampilan",
          nameDescription: "Gunakan nama yang mudah dikenali di produk.",
          nameRequired: "Nama tampilan wajib diisi.",
          nameTooLong: "Nama tampilan maksimal 100 karakter.",
          save: "Simpan profil",
          saved: "Profil tersimpan.",
          saving: "Menyimpan...",
          title: "Edit profil",
        },
        preview: {
          description: "Periksa cepat sebelum menyimpan perubahan.",
          title: "Pratinjau",
        },
        title: "Edit profil",
      },
    },
  },
} satisfies Resource;

export const i18n = createFrontendI18n({
  appName: "platform",
  defaultNamespace: "common",
  resources,
});
