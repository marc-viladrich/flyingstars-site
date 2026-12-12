---
question: "What does a show with 100, 300, 500 or 1,000 drones cost?"
tags: [preise-moritz]
order: 4
draft: false
translationContractVersion: 2
translationSourceHash: 704fcde48c9c1befd40ef1eaf429895f34cbe2ef70b343996aba0bad79941a8f
translationEvidence:
  version: 2
  addressing: stable-keys
  locale: en
  sourceFingerprint: 704fcde48c9c1befd40ef1eaf429895f34cbe2ef70b343996aba0bad79941a8f
  fields:
    - address: /body
      sourceFingerprint: 19d33b87e2e5287f3007221a8b602161564512c957772294b3e0627616779c18
      targetFingerprint: 414d4c1aa03e3974518c608059f15a865d27b3e3de22d45b9c57523db049bf0c
      status: adopted-existing
    - address: /question
      sourceFingerprint: d6328762a581b0dfef0da834af8e29861cbcd55d4481a22bd46858c0dcd000c1
      targetFingerprint: b4ecc840308443e91e95fbf86b516b3aded47ae5921a33b6e0f2662e26cc2cf2
      status: adopted-existing
---

The number of flying objects is decisive for the price. 100 drones cost {{price.base}} (excluding VAT), each additional drone {{price.perDrone}}. That puts 300 drones at {{price.list.300}}, 500 drones at {{price.list.500}} and 1,000 drones at {{price.list.1000}} (all excluding VAT, before discounts of up to {{price.maxDiscount}}).
