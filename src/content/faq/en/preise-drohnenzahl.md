---
question: "What does a show with 100, 300, 500 or 1,000 drones cost?"
tags: [preise-moritz]
order: 4
draft: false
translationContractVersion: 2
translationSourceHash: e247bd5220646d6d5801ad1b6f5c7b153543b9483dac05ae5e2ca26226b45e0a
translationEvidence:
  version: 2
  addressing: stable-keys
  locale: en
  sourceFingerprint: e247bd5220646d6d5801ad1b6f5c7b153543b9483dac05ae5e2ca26226b45e0a
  fields:
    - address: /body
      sourceFingerprint: bb02c85ce209c78f427e19da862151862b659dec5d724e08b09bb43f9a7d005c
      targetFingerprint: 47165639fb7ede7c5770c714e2667c4562e2d24d2e5007a0746f372b80407c5b
      status: adopted-existing
    - address: /question
      sourceFingerprint: d6328762a581b0dfef0da834af8e29861cbcd55d4481a22bd46858c0dcd000c1
      targetFingerprint: b4ecc840308443e91e95fbf86b516b3aded47ae5921a33b6e0f2662e26cc2cf2
      status: adopted-existing
---

The number of flying objects is decisive for the price. 100 drones cost {{price.base}} (excluding VAT), each additional drone {{price.perDrone}}. That puts 300 drones at {{price.list.300}}, 500 drones at {{price.list.500}} and 1,000 drones at {{price.list.1000}} (all excluding VAT, before discounts of up to {{price.maxDiscount}}).
