import { PLATFORM_PROFILES, type PlatformProfile } from './platformProfiles'

export const sourceLinks: Record<string, string> = {
  WhatsApp: 'https://github.com/WhatsApp/stickers/blob/main/Android/README.md',
  Telegram: 'https://core.telegram.org/import-stickers',
  Slack: 'https://slack.com/help/articles/206870177-Add-custom-emoji-and-aliases-to-your-workspace',
  Discord: 'https://support.discord.com/hc/en-us/articles/4402687377815-Tips-for-Sticker-Creators-FAQ',
  Signal: 'https://support.signal.org/hc/en-us/articles/360031836512-Stickers',
  'Google Chat': 'https://support.google.com/chat/answer/12800149',
  WeChat: 'https://sticker.weixin.qq.com/',
}

export const customProfile: PlatformProfile = {
  id: 'custom', platform: 'Custom', assetKind: 'sticker', motion: 'static',
  outputWidth: 512, outputHeight: 512, dimensionRule: 'custom',
  preferredFormat: 'image/png', allowedFormats: ['image/png', 'image/webp', 'image/jpeg'],
  requirementStrength: 'unverified', sourceName: 'User-selected dimensions and format', lastReviewed: '2026-11-30',
}

export const profiles = [...PLATFORM_PROFILES, customProfile]

export const staticProfiles = profiles.filter(profile => profile.motion === 'static')
export const motionProfiles = profiles.filter(profile => profile.motion === 'animated')
export const motionEnabled = (profile: PlatformProfile) => ['image/gif', 'image/apng'].includes(profile.preferredFormat)
export const presetLabel = (profile: PlatformProfile) => profile.id === 'custom' ? 'Custom size' : `${profile.platform} · ${profile.assetKind}`
export function profileLink(profile: PlatformProfile) {
  if (profile.id.startsWith('discord-') && profile.assetKind === 'emoji')
    return 'https://support.discord.com/hc/en-us/articles/360036479811-How-to-Add-Custom-Emojis-on-Discord'
  if (profile.id.startsWith('telegram-video-')) return 'https://core.telegram.org/stickers/webm-vp9-encoding'
  if (profile.id === 'telegram-static-emoji') return 'https://core.telegram.org/stickers#static-stickers-and-emoji'
  return sourceLinks[profile.platform]
}
