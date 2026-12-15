---
title: "शुद्धगतिकी (Kinematics): 1D गति, सापेक्ष वेग एवं प्रक्षेप्य गति"
description: "JEE और NEET के लिए शुद्धगतिकी के संपूर्ण नोट्स — कलन आधारित समीकरण, सापेक्ष गति और प्रक्षेप्य गति के सूत्र एवं उदाहरण।"
slug: "kinematics"
exam:
  - jee-main
  - neet
subject: "physics"
chapter: "kinematics"
topic: "relative-motion"
level: "intermediate"
language: "hi"
translationOf: "/physics/kinematics/"
prerequisites:
  - "बुनियादी अवकलन और समाकलन"
related: []
lastReviewed: "2026-12-02"
version: "1.0.0"
author: "Shivam"
reviewer: "Shivam"
sources:
  - "NCERT भौतिकी कक्षा 11 भाग 1"
tags:
  - "kinematics"
practiceSetId: "physics/kinematics"
status: "published"
changelog:
  - version: "1.0.0"
    date: "2026-12-02"
    note: "Initial Hindi version of Kinematics chapter notes."
---

## सीखने के उद्देश्य
- दूरी और विस्थापन तथा औसत चाल और औसत वेग में अंतर समझना।
- परिवर्ती त्वरण के लिए $v = \frac{dx}{dt}$ और $a = v\frac{dv}{dx}$ का उपयोग करना।
- सापेक्ष गति और प्रक्षेप्य गति के मुख्य सूत्र प्राप्त करना।

## मुख्य सिद्धांत: 1D गति एवं सापेक्ष वेग

{% definition "तात्क्षणिक वेग एवं त्वरण" %}
$$v = \frac{dx}{dt}, \qquad a = \frac{dv}{dt} = v\frac{dv}{dx}$$
{% enddefinition %}

जब दो वस्तुएँ विपरीत दिशाओं में चाल $v_A$ तथा $v_B$ से चलती हैं, तो उनका सापेक्ष वेग परिमाण $v_{\text{rel}} = v_A + v_B$ होता है।

<a id="quick-revision-formula-sheet"></a>

## प्रक्षेप्य गति के सूत्र

{% formula "प्रक्षेप्य गति (समतल भूमि पर)" %}
$$T = \frac{2u\sin\theta}{g}, \qquad H = \frac{u^2\sin^2\theta}{2g}, \qquad R = \frac{u^2\sin 2\theta}{g}$$
{% endformula %}

{% interactive "projectile-sim", "इंटरैक्टिव प्रक्षेप्य गति सिम्युलेटर (Projectile Lab)" %}

{% warning "सामान्य त्रुटि" %}
अधिकतम ऊँचाई पर केवल ऊर्ध्वाधर वेग $v_y = 0$ होता है; क्षैतिज वेग $v_x = u\cos\theta$ शून्य नहीं होता।
{% endwarning %}
