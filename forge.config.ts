import type { ForgeConfig } from '@electron-forge/shared-types'
import { MakerSquirrel } from '@electron-forge/maker-squirrel'
import { MakerZIP } from '@electron-forge/maker-zip'
import { MakerDeb } from '@electron-forge/maker-deb'
import { MakerRpm } from '@electron-forge/maker-rpm'
import { VitePlugin } from '@electron-forge/plugin-vite'
import { FusesPlugin } from '@electron-forge/plugin-fuses'
import { FuseV1Options, FuseVersion } from '@electron/fuses'

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    name: 'Collabute',
    executableName: 'collabute',
    appBundleId: 'com.collabute.desktop',
    appCategoryType: 'public.app-category.productivity',
    icon: './assets/icons/app-icon',
    osxSign: {},
    osxNotarize: (process.env.APPLE_ID && process.env.APPLE_PASSWORD && process.env.APPLE_TEAM_ID) ? {
      appleId: process.env.APPLE_ID,
      appleIdPassword: process.env.APPLE_PASSWORD,
      teamId: process.env.APPLE_TEAM_ID,
    } : undefined,
    extraResource: [
      './assets',
      './native/CollabuteAudio/.build/release/collabute-audio',
    ],
    protocols: [
      {
        name: 'Collabute',
        schemes: ['collabute'],
      },
    ],
    extendInfo: {
      NSMicrophoneUsageDescription: 'Collabute needs microphone access to record your voice during meetings.',
      NSScreenCaptureUsageDescription: 'Collabute needs screen recording permission to capture meeting audio from your system.',
      NSCalendarsUsageDescription: 'Collabute needs calendar access to detect and sync your upcoming meetings.',
      LSUIElement: false,
    },
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      name: 'Collabute',
      setupIcon: './assets/icons/app-icon.ico',
    }),
    new MakerZIP({}, ['darwin']),
    new MakerRpm({
      options: {
        icon: './assets/icons/app-icon.png',
      },
    }),
    new MakerDeb({
      options: {
        icon: './assets/icons/app-icon.png',
        maintainer: 'Collabute',
        homepage: 'https://collabute.com',
      },
    }),
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main/index.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload/index.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
}

export default config
