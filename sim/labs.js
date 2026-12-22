// 實驗清單：sim/index.html 與網站首頁共用，新增實驗只要改這裡。
// 結構：大類 → 小標 → [實驗 id, 名稱]。每個實驗只放一處，歸類原則：
//   波動與聲音＝力學波與聲波；幾何光學＝用「光線」就能解釋；物理光學＝要用光的「波動性」才能解釋。
window.SIM_CATEGORY_NAMES = {
  "wave": "波動與聲音",
  "geometric": "幾何光學",
  "physical": "物理光學",
  "mechanics": "力學",
  "fluid": "流體",
  "thermal": "熱學",
  "electromagnetism": "電磁",
  "astronomy": "天文",
  "modern": "近代物理",
  "chematom": "原子與週期表",
  "chembond": "化學鍵與分子",
  "chemsolution": "溶解、水合與解離",
  "chemreaction": "化學反應",
  "chemelectro": "電化學與氣體製備"
};
// 科目 → 大類。沒有列在這裡的大類都算物理
window.SIM_SUBJECTS = {
  physics: { name: "物理", categories: ["wave", "geometric", "physical", "mechanics", "fluid", "thermal", "electromagnetism", "astronomy", "modern"] },
  chemistry: { name: "化學", categories: ["chematom", "chembond", "chemsolution", "chemreaction", "chemelectro"] }
};
window.SIM_LAB_GROUPS = {
  wave: [
    ["波的傳播", [
      ["drive","同源橫波與縱波"],
      ["huygens","惠更斯原理"],
      ["wavereflect","波的反射與透射"]
    ]],
    ["疊加與干涉", [
      ["standing","駐波疊加"],
      ["wave2d","二維波動疊加"],
      ["ripple","水波槽干涉"]
    ]],
    ["聲音", [
      ["sound","揚聲器與麥克風"],
      ["aircolumn","空氣柱共鳴"],
      ["beats","拍頻"],
      ["doppler","都卜勒效應"],
      ["echo","山谷回聲"],
      ["bat","蝙蝠超音波定位"]
    ]]
  ],
  geometric: [
    ["光的直進", [
      ["shadow","影子：本影與半影"],
      ["pinhole","針孔成像"]
    ]],
    ["反射與面鏡", [
      ["planemirror","平面鏡成像：光路圖與最小鏡子"],
      ["reflection","鏡中成像與水中倒影"],
      ["trifold","多面鏡"],
      ["mirror","凹面鏡與凸面鏡成像"],
      ["aberration","球面與拋物面聚焦"],
      ["optlever","光槓桿：放大微小的轉動"]
    ]],
    ["折射與色散", [
      ["refraction","折射與全反射"],
      ["depth","視深：水中物體看起來變淺"],
      ["mirage","海市蜃樓"],
      ["prism","稜鏡色散"],
      ["rainbow","彩虹"]
    ]],
    ["透鏡與光學儀器", [
      ["lens","透鏡成像"],
      ["eye","眼睛成像"],
      ["camera","相機對焦"],
      ["microscope","顯微鏡"]
    ]]
  ],
  physical: [
    ["干涉與繞射", [
      ["double","雙狹縫干涉"],
      ["single","單狹縫繞射"],
      ["film","薄膜干涉"]
    ]],
    ["偏振與散射", [
      ["malus","偏振片與馬呂斯定律"],
      ["brewster","布魯斯特角"],
      ["atmosphere","大氣散射與星光閃爍"]
    ]]
  ],
  mechanics: [
    ["運動學", [
      ["projectile","拋體運動"],
      ["river","相對運動：渡河"]
    ]],
    ["力與牛頓定律", [
      ["incline","斜面與摩擦力"],
      ["stacked","疊體與摩擦力"],
      ["connected","連體運動與繩張力"],
      ["pulley","滑輪組"],
      ["drag","空氣阻力與終端速度"]
    ]],
    ["圓周運動與振動", [
      ["circular","圓周運動與投影"],
      ["banked","圓錐擺與傾斜彎道"],
      ["vcircle","鉛直圓周運動"],
      ["circlemix","圓周運動綜合題"],
      ["shm","單擺與簡諧運動"],
      ["shmmix","簡諧運動綜合題"],
      ["resonance","受迫振動與共振"]
    ]],
    ["能量與動量", [
      ["coaster","雲霄飛車與能量守恆"],
      ["collision","碰撞與動量守恆"],
      ["collision2d","二維碰撞"],
      ["momentum","動量守恆綜合題"]
    ]],
    ["力矩與轉動", [
      ["lever","力矩與槓桿平衡"],
      ["rolling","滾動競賽與轉動慣量"],
      ["skater","滑冰者與角動量"],
      ["precession","角動量與進動"]
    ]]
  ],
  fluid: [
    ["", [
      ["pressure","液體壓力與帕斯卡原理"],
      ["buoyancy","浮力與阿基米德原理"],
      ["floatshm","浮體上下振盪"]
    ]]
  ],
  thermal: [
    ["熱量與溫度", [
      ["heatmix","熱平衡與混合"],
      ["phase","加熱曲線：比熱與潛熱"]
    ]],
    ["氣體與分子運動", [
      ["gas","氣體分子運動與壓力"],
      ["pv","理想氣體：P、V、n、T 與狀態圖"],
      ["brownian","布朗運動與擴散"]
    ]]
  ],
  electromagnetism: [
    ["靜電與電路", [
      ["efield","電場與等位線"],
      ["circuit","串並聯電路"],
      ["rc","電容器充放電"]
    ]],
    ["電流的磁效應", [
      ["wirefield","電流的磁效應"],
      ["bell","自斷電電鈴"],
      ["motor","直流馬達"]
    ]],
    ["電磁感應", [
      ["lenz","冷次定律"],
      ["brake","磁煞車"],
      ["generator","交流發電機"],
      ["transformer","變壓器"]
    ]],
    ["帶電粒子的運動", [
      ["crt","電子束偏轉（示波管）"],
      ["selector","速度選擇器"],
      ["spectrometer","質譜儀"],
      ["cyclotron","迴旋加速器"]
    ]]
  ],
  astronomy: [
    ["地球、月球與太陽", [
      ["moonphase","月相"],
      ["seasons","四季成因"],
      ["tides","潮汐"],
      ["eclipse","日食與月食"]
    ]],
    ["行星與衛星的運動", [
      ["retrograde","行星逆行"],
      ["kepler","克卜勒定律"],
      ["satellite","人造衛星與宇宙速度"]
    ]],
    ["恆星與宇宙", [
      ["parallax","恆星視差"],
      ["orbitdoppler","視向速度與都卜勒"],
      ["hubble","哈伯定律與宇宙膨脹"]
    ]]
  ],
  modern: [
    ["電子與原子核的發現", [
      ["cathode","陰極射線：電子的發現"],
      ["millikan","密立坎油滴實驗：電荷有最小單位"],
      ["alphagold","α 粒子散射：發現原子核"],
      ["rutherford","拉塞福散射"]
    ]],
    ["光與量子", [
      ["blackbody","黑體輻射"],
      ["photoelectric","光電效應"],
      ["spectra","氣體放電光譜"],
      ["bohr","波耳模型與物質波"]
    ]],
    ["放射性", [
      ["decay","放射性衰變與半衰期"]
    ]]
  ],
  chematom: [
    ["", [
      ["atom","原子結構：質子、中子與電子"],
      ["orbital","原子軌域與電子組態"],
      ["periodic","週期表與元素的週期性"]
    ]]
  ],
  chembond: [
    ["化學鍵", [
      ["ionic","離子鍵與離子晶體"],
      ["covalent","共價鍵、鍵長與極性"]
    ]],
    ["分子", [
      ["vsepr","分子的立體形狀"],
      ["imf","分子間作用力與氫鍵"]
    ]]
  ],
  chemsolution: [
    ["溶解與水合", [
      ["dissolve","溶解：水分子怎麼拆開晶體"],
      ["hydration","水合離子與結晶水"],
      ["solubility","溶解度與動態平衡"]
    ]],
    ["解離與酸鹼", [
      ["ionize","解離：強弱電解質與導電"],
      ["titrate","酸鹼中和與滴定"]
    ]]
  ],
  chemreaction: [
    ["原子重新組合", [
      ["synthesis","化合與分解：原子重新排列"],
      ["precipitate","沉澱反應與離子方程式"]
    ]],
    ["快慢與限度", [
      ["rate","反應速率與碰撞理論"],
      ["equil","化學平衡與勒沙特列原理"]
    ]]
  ],
  chemelectro: [
    ["", [
      ["galvanic","化學電池：鋅銅電池"],
      ["electrolysis","電解與電鍍"],
      ["gasprep","氣體的製備與收集"]
    ]]
  ]
};
// 攤平成「大類 → 實驗」，給只需要清單的程式用
window.SIM_LABS = Object.fromEntries(Object.entries(window.SIM_LAB_GROUPS).map(([category, groups]) => [category, groups.flatMap(([, labs]) => labs)]));
