---
question: "Wat kost een show met 100, 300, 500 of 1000 drones?"
tags: [preise-moritz]
order: 4
draft: false
translationContractVersion: 2
translationSourceHash: e247bd5220646d6d5801ad1b6f5c7b153543b9483dac05ae5e2ca26226b45e0a
translationEvidence:
  version: 2
  addressing: stable-keys
  locale: nl
  sourceFingerprint: e247bd5220646d6d5801ad1b6f5c7b153543b9483dac05ae5e2ca26226b45e0a
  fields:
    - address: /body
      sourceFingerprint: bb02c85ce209c78f427e19da862151862b659dec5d724e08b09bb43f9a7d005c
      targetFingerprint: c51eef991a13d94c970bbf03b9fc47d9f480e3ac1fe27675549b0cbd4a48ab88
      status: adopted-existing
    - address: /question
      sourceFingerprint: d6328762a581b0dfef0da834af8e29861cbcd55d4481a22bd46858c0dcd000c1
      targetFingerprint: 3e9eb6012c22f9df94394a7ad097ae6d9030bd203b2d543076cf0e4ef3a79bb9
      status: adopted-existing
---

Het aantal vliegende objecten is doorslaggevend voor de prijs. 100 drones kosten {{price.base}} (exclusief btw), elke extra drone {{price.perDrone}}. 300 drones komen daarmee op {{price.list.300}}, 500 drones op {{price.list.500}} en 1.000 drones op {{price.list.1000}} (telkens exclusief btw, vóór kortingen tot {{price.maxDiscount}}).
