# Store checklist

Nothing here has been reviewed by a store yet.

## Done in the app
- Privacy policy (PRIVACY.md) linked in onboarding and settings
- Account deletion inside the app
- User content: rules to accept, hide, block, report link
- Explanation before asking for background location
- Unused permissions removed
- No reward for amount or duration of drinking; the estimate warns against driving

## Open: Google Play
- Developer account; new personal accounts need a closed test with 12 testers for 14 days
- Contact address and legal notice in the privacy policy; reporting contact that does not require GitHub
- Public repository or another public URL for the privacy policy and deletion instructions
- Data safety form (location, photos, name; encrypted in transit; deletable)
- Background location declaration with a demo video
- Content rating questionnaire (alcohol reference)
- Signed app bundle with a current target SDK
- Check the terms of the Esri satellite tiles and the OSM tile usage policy

## Open: Apple App Store
- There is no iOS build yet (no bundle identifier, no purpose strings, no test device)
- Paid developer account, privacy labels, age rating
- Push must work on iOS too: the app code (Expo push) is shared; still needed are an APNs key uploaded
  to Expo (requires the paid developer account), the notification permission flow tested on a device,
  and the background modes for the fallback check
- Review risk: apps may be rejected for encouraging alcohol use (guideline 1.4.3)
