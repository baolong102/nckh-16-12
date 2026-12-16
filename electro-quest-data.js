/**
 * electro-quest-data.js
 * Dữ liệu Vật lý 11 (GDPT 2018):
 * - Thẻ công thức lọc theo từng màn (không nhồi nhét công thức không liên quan)
 * - Các lựa chọn có độ dài và cấu trúc cân đối, gắn trực tiếp với số liệu đo 3D
 */

(function () {
  'use strict';

  const LAW_CARDS = [
    // Màn 1: Trường Tĩnh Điện
    { id: 'coulomb', dungeon: 0, formula: '$|\\overrightarrow{F_{12}}| = |\\overrightarrow{F_{21}}|$', name: 'Coulomb và Newton III' },
    { id: 'field_def', dungeon: 0, formula: '$E = \\dfrac{F}{|q|}$', name: 'Cường độ điện trường' },
    { id: 'field_point', dungeon: 0, formula: '$E = \\dfrac{k|Q|}{\\varepsilon r^2}$', name: 'Điện trường điện tích điểm' },

    // Màn 2: Vectơ và Quỹ Đạo
    { id: 'superpos', dungeon: 1, formula: '$\\overrightarrow{E} = \\overrightarrow{E_1} + \\overrightarrow{E_2}$', name: 'Chồng chất điện trường' },
    { id: 'work_parabola', dungeon: 1, formula: '$y = \\dfrac{|q|UL^2}{2mdv_0^2}$', name: 'Quỹ đạo trong tụ phẳng' },
    { id: 'work_field', dungeon: 1, formula: '$A = qEd$', name: 'Công của lực điện' },

    // Màn 3: Tụ Điện
    { id: 'cap_u', dungeon: 2, formula: '$U = \\text{const}$ (Đóng $K$)', name: 'Tụ nối nguồn: $Q = CU$' },
    { id: 'cap_q', dungeon: 2, formula: '$Q = \\text{const}$ (Ngắt $K$)', name: 'Tụ cô lập: $W = \\dfrac{Q^2}{2C}$' },
    { id: 'cap_geom', dungeon: 2, formula: '$C = \\dfrac{\\varepsilon S}{4\\pi kd}$', name: 'Điện dung tụ phẳng' }
  ];

  const DUNGEONS = [
    {
      id: 0,
      title: 'Màn 1: Trường Tĩnh Điện',
      enemies: [
        {
          id: 'coulomb_mirror',
          name: 'Khủng Long Bạo Chúa',
          topicId: 'coulomb',
          topicLabel: 'Bài 16: Lực tương tác giữa các điện tích',
          bookRef: 'Dựa vào nội dung Bài 16 (SGK Vật lý 11 KNTT, Mục I & II.2 - Định luật Coulomb; SGV tr. 69): hai điện tích tương tác bằng cặp lực trực đối có độ lớn bằng nhau, tỉ lệ nghịch với $\\varepsilon r^2$.',
          maxHp: 100,
          shields: 1,
          defaultParams: { r: 2, epsilon: 1 },
          controls: [
            { key: 'r', type: 'slider', label: 'Khoảng cách $r$', min: 1, max: 4, step: 0.1, unit: 'm' },
            {
              key: 'epsilon',
              type: 'toggle',
              label: 'Môi trường $\\varepsilon$',
              options: [
                { val: 1, label: 'Không khí: 1' },
                { val: 81, label: 'Nước cất: 81' }
              ]
            }
          ],
          scanPrompt: 'Tại $r = 2{,}0\\text{ m}$ và $\\varepsilon = 1$, kết quả đo lực nào đúng?',
          scanCards: [
            { text: '$|\\overrightarrow{F_{12}}| = 36{,}00\\text{ mN} \\;|\\; |\\overrightarrow{F_{21}}| = 36{,}00\\text{ mN}$', isObjective: true },
            { text: '$|\\overrightarrow{F_{12}}| = 9{,}00\\text{ mN} \\;|\\; |\\overrightarrow{F_{21}}| = 36{,}00\\text{ mN}$', isObjective: false },
            { text: '$|\\overrightarrow{F_{12}}| = 36{,}00\\text{ mN} \\;|\\; |\\overrightarrow{F_{21}}| = 144{,}00\\text{ mN}$', isObjective: false }
          ],
          poePrompt: 'Khi tăng $r$ hoặc chọn Nước cất ($\\varepsilon = 81$), lực tương tác $F$ thay đổi thế nào?',
          poeOptions: ['Giảm tỉ lệ nghịch với $\\varepsilon r^2$', 'Giảm đi đúng một nửa', 'Tăng tỉ lệ thuận với $\\varepsilon$'],
          poeCorrect: 0,
          requireParams: (p) => p.epsilon !== 1 || Math.abs(p.r - 2) >= 0.2,
          craftAmmoText: (p) => `$r = ${p.r}\\text{ m},\\; \\varepsilon = ${p.epsilon}:\\; |\\overrightarrow{F_{12}}| = |\\overrightarrow{F_{21}}| = ${(144 / (p.epsilon * p.r * p.r)).toFixed(2)}\\text{ mN}$`,
          sidekickTrap: {
            quote: '“$q_2$ lớn gấp $4$ lần $q_1$ nên lực tác dụng lên $q_1$ cũng lớn gấp $4$ lần!”',
            consequence: 'Sai bản chất cặp lực trực đối (−25 HP).'
          },
          correctLawId: 'coulomb',
          bossTaunt: {
            quote: '“Hai điện tích khác độ lớn thì lực tác dụng lên hạt nhỏ phải lớn hơn chứ?”',
            question: 'Kết luận nào đúng theo định luật Coulomb?',
            options: [
              'Hai lực trực đối luôn có độ lớn bằng nhau: $|\\overrightarrow{F_{12}}| = |\\overrightarrow{F_{21}}|$.',
              'Điện tích lớn hơn luôn hút điện tích nhỏ với lực lớn hơn.',
              'Trong môi trường nước cất hai lực tác dụng không bằng nhau.'
            ],
            correctIdx: 0
          },
          scaffolding: [
            'Mức 1: So sánh độ dài hai mũi tên lực trên mô hình 3D.',
            'Mức 2: Thay đổi khoảng cách $r$ hoặc chọn Nước cất để quan sát.',
            'Mức 3: Công thức định luật Coulomb: $|\\overrightarrow{F_{12}}| = |\\overrightarrow{F_{21}}| = \\dfrac{k|q_1 q_2|}{\\varepsilon r^2}$.'
          ],
          intro: {
            poePrompt: 'Nhìn mũi tên lực giữa hai quả cầu: khi kéo ra xa (tăng $r$) hoặc chọn Nước cất, mũi tên lực sẽ thế nào?',
            poeOptions: ['Ngắn đi (lực tương tác yếu đi)', 'Dài ra (lực tương tác mạnh lên)', 'Giữ nguyên độ dài như ban đầu'],
            tauntQuote: '“Hai quả cầu đặt càng xa nhau hoặc ngập trong nước thì lực đẩy/hút giữa chúng thay đổi thế nào?”',
            tauntQuestion: 'Chọn nhận xét đúng từ thí nghiệm 3D vừa quan sát:',
            tauntOptions: [
              'Càng xa nhau hoặc ở trong nước cất lực càng yếu; lực trên hai quả cầu luôn bằng nhau.',
              'Quả cầu to hơn luôn đẩy quả cầu nhỏ với lực mạnh hơn.',
              'Khoảng cách càng xa thì lực tương tác càng mạnh lên.'
            ]
          }
        },
        {
          id: 'field_phantom',
          name: 'Khủng Long (Thử Thách 2)',
          topicId: 'field',
          topicLabel: 'Bài 17: Khái niệm & Cường độ điện trường',
          bookRef: 'Dựa vào nội dung Bài 17 (SGK Vật lý 11 KNTT, Mục I & II - Khái niệm và Cường độ điện trường): điện trường tồn tại quanh điện tích nguồn $Q$; $E = \\dfrac{k|Q|}{\\varepsilon r^2}$ không phụ thuộc điện tích thử $q$.',
          maxHp: 100,
          shields: 1,
          defaultParams: { qProbe: 2, r: 2 },
          controls: [
            {
              key: 'qProbe',
              type: 'toggle',
              label: 'Điện tích thử $q$ tại $M$',
              options: [
                { val: 2, label: '+2 nC' },
                { val: -2, label: '−2 nC' },
                { val: 0, label: 'Rút $q$ (0)' }
              ]
            },
            { key: 'r', type: 'slider', label: 'Khoảng cách $r$', min: 1, max: 3, step: 0.1, unit: '$r_0$' }
          ],
          scanPrompt: 'Tại $r = 2{,}0\\,r_0$ với $q = +2\\text{ nC}$, số liệu cảm biến nào đúng?',
          scanCards: [
            { text: '$F = 18{,}0\\,\\mu\\text{N} \\;|\\; E = 9{,}0\\text{ kV/m}$', isObjective: true },
            { text: '$F = 18{,}0\\,\\mu\\text{N} \\;|\\; E = 0{,}0\\text{ kV/m}$', isObjective: false },
            { text: '$F = 9{,}0\\,\\mu\\text{N} \\;|\\; E = 18{,}0\\text{ kV/m}$', isObjective: false }
          ],
          poePrompt: 'Khi đổi dấu $q$ hoặc rút bỏ $q$ về $0$, vectơ cường độ điện trường $\\overrightarrow{E}$ tại $M$ sẽ?',
          poeOptions: ['Giữ nguyên (chỉ phụ thuộc nguồn $Q$ và $r$)', 'Biến mất về $0$ khi rút bỏ $q$', 'Đảo ngược chiều khi đổi dấu $q$'],
          poeCorrect: 0,
          requireParams: (p) => p.qProbe === 0 || Math.abs(p.r - 2) >= 0.2 || p.qProbe === -2,
          craftAmmoText: (p) => `$q = ${p.qProbe}\\text{ nC},\\; r = ${p.r}\\,r_0:\\; E = ${(36 / (p.r * p.r)).toFixed(1)}\\text{ kV/m}$`,
          sidekickTrap: {
            quote: '“Khi rút bỏ $q$ thì lực $F = 0$, suy ra $E = \\dfrac{F}{|q|}$ cũng bằng $0$!”',
            consequence: 'Nhầm lẫn $E$ phụ thuộc vào điện tích thử (−25 HP).'
          },
          correctLawId: 'field_def',
          bossTaunt: {
            quote: '“Công thức ghi $E = \\dfrac{F}{|q|}$, không có $q$ thì lấy đâu ra lực để có điện trường?”',
            question: 'Vì sao $\\overrightarrow{E}$ tại $M$ vẫn tồn tại khi rút bỏ điện tích thử $q$?',
            options: [
              '$\\overrightarrow{E}$ là đặc trưng của điện trường do nguồn $Q$ gây ra, không phụ thuộc $q$.',
              'Khi không có điện tích thử $q$ thì lực $F$ bằng $0$ nên $E$ cũng bằng $0$.',
              'Đặt điện tích thử $q$ âm sẽ làm đảo ngược chiều đường sức của nguồn.'
            ],
            correctIdx: 0
          },
          scaffolding: [
            'Mức 1: Thử bấm “−2 nC” và “Rút $q$ (0)” rồi quan sát mũi tên vàng $\\overrightarrow{E}$.',
            'Mức 2: Lực $\\overrightarrow{F}$ đổi chiều theo dấu $q$, nhưng mũi tên vàng $\\overrightarrow{E}$ có đổi không?',
            'Mức 3: Công thức: $E = \\dfrac{F}{|q|} = \\dfrac{k|Q|}{\\varepsilon r^2}$.'
          ],
          intro: {
            poePrompt: 'Thử đổi dấu điện tích thử $q$ ($+2$ sang $-2\\text{ nC}$) hoặc rút bỏ $q$ (về $0$). Mũi tên vàng $\\overrightarrow{E}$ tại $M$ có đổi hay biến mất không?',
            poeOptions: ['Giữ nguyên hướng và độ dài như cũ', 'Biến mất hoàn toàn khi rút bỏ $q$', 'Đảo ngược hướng khi đổi dấu $q$'],
            tauntQuote: '“Khi rút quả cầu thử $q$ ra khỏi điểm $M$, vùng không gian quanh $Q$ có còn điện trường không?”',
            tauntQuestion: 'Chọn kết luận trực quan từ mô hình 3D:',
            tauntOptions: [
              'Vẫn còn — điện trường do nguồn $Q$ tạo ra, không phụ thuộc vào việc có đặt $q$ hay không.',
              'Không còn — rút $q$ đi thì điện trường tại $M$ lập tức biến mất.',
              'Chỉ tồn tại điện trường khi đặt điện tích thử mang dấu dương.'
            ]
          }
        }
      ]
    },

    {
      id: 1,
      title: 'Màn 2: Vectơ và Quỹ Đạo',
      enemies: [
        {
          id: 'superposition_knight',
          name: 'Voi Siêu To',
          topicId: 'field',
          topicLabel: 'Bài 17: Khái niệm & Cường độ điện trường',
          bookRef: 'Dựa vào nội dung Bài 17 (SGK Vật lý 11 KNTT, Mục II - Cường độ điện trường của hệ điện tích; SGV tr. 74): tổng hợp điện trường tuân theo quy tắc cộng vectơ $\\overrightarrow{E} = \\overrightarrow{E_1} + \\overrightarrow{E_2}$.',
          maxHp: 100,
          shields: 1,
          defaultParams: { probeX: -1 },
          controls: [
            { key: 'probeX', type: 'slider', label: 'Vị trí đầu dò $M$', min: -6, max: 6, step: 0.2, unit: 'cm' }
          ],
          scanPrompt: 'Tại $x = -1\\text{ cm}$ ($r_1 = 3\\text{ cm},\\; r_2 = 5\\text{ cm}$), hai mũi tên $\\overrightarrow{E_1}$ và $\\overrightarrow{E_2}$ thế nào?',
          scanCards: [
            { text: '$\\overrightarrow{E_1}$ và $\\overrightarrow{E_2}$ hướng cùng chiều', isObjective: true },
            { text: '$\\overrightarrow{E_1}$ và $\\overrightarrow{E_2}$ hướng ngược chiều', isObjective: false },
            { text: '$\\overrightarrow{E_1}$ và $\\overrightarrow{E_2}$ vuông góc nhau', isObjective: false }
          ],
          poePrompt: 'Kéo đầu dò $M$ vào khoảng giữa ($-3$ đến $+3\\text{ cm}$): hai vectơ $\\overrightarrow{E_1}$ và $\\overrightarrow{E_2}$ sẽ?',
          poeOptions: ['Hướng cùng chiều nhau nên tổng hợp khác $0$', 'Hướng ngược chiều nhau và triệt tiêu về $0$', 'Tạo với nhau một góc vuông $90^\\circ$'],
          poeCorrect: 0,
          requireParams: (p) => Math.abs(p.probeX) <= 3,
          craftAmmoText: (p) => `$x = ${p.probeX}\\text{ cm}:\\; \\overrightarrow{E_1}$ cùng chiều $\\overrightarrow{E_2}$`,
          sidekickTrap: {
            quote: '“Một bên $+Q$, một bên $-Q$ thì ở giữa cộng lại chắc chắn bằng $0$!”',
            consequence: 'Cộng đại số thay vì cộng vectơ (−25 HP).'
          },
          correctLawId: 'superpos',
          bossTaunt: {
            quote: '“Tổng đại số $(+Q) + (-Q) = 0$, tại sao ở trung điểm điện trường vẫn khác $0$?”',
            question: 'Giải thích nào đúng theo nguyên lý chồng chất điện trường?',
            options: [
              '$\\overrightarrow{E_1}$ hướng ra xa $+Q$ và $\\overrightarrow{E_2}$ hướng vào $-Q$ nên hai vectơ cùng chiều.',
              'Chỉ hai điện tích cùng dấu ở trung điểm mới có điện trường khác $0$.',
              'Do khoảng cách từ trung điểm tới hai nguồn khác nhau nên không triệt tiêu.'
            ],
            correctIdx: 0
          },
          scaffolding: [
            'Mức 1: Kéo đầu dò $M$ vào khoảng $-3$ đến $+3\\text{ cm}$ để quan sát.',
            'Mức 2: Quan sát hướng của mũi tên Đỏ ($\\overrightarrow{E_1}$) và mũi tên Xanh ($\\overrightarrow{E_2}$).',
            'Mức 3: Nguyên lý chồng chất vectơ: $\\overrightarrow{E} = \\overrightarrow{E_1} + \\overrightarrow{E_2}$.'
          ],
          intro: {
            poePrompt: 'Kéo đầu dò $M$ vào khoảng giữa ($-3$ đến $+3\\text{ cm}$): nhìn xem hai mũi tên đỏ và xanh chỉ cùng một phía hay ngược nhau?',
            poeOptions: ['Cùng hướng về một phía nên cộng hưởng mạnh hơn', 'Ngược hướng nhau nên triệt tiêu về $0$', 'Vuông góc với thanh nối hai quả cầu'],
            tauntQuote: '“Vì sao đặt đầu dò giữa hai quả cầu trái dấu ($+$Đỏ và $-$Xanh) thì hai mũi tên lại cùng chiều?”',
            tauntQuestion: 'Chọn cách hiểu trực quan nhất:',
            tauntOptions: [
              'Mũi tên từ cực $(+)$ hướng ra ngoài, tới cực $(-)$ hướng vào trong nên cả hai cùng hướng về $(-)$.',
              'Hai điện tích trái dấu luôn triệt tiêu điện trường ở chính giữa.',
              'Đầu dò $M$ tự sinh ra điện trường đẩy về một phía.'
            ]
          }
        },
        {
          id: 'trajectory_gunner',
          name: 'Voi Siêu To (Thử Thách 2)',
          topicId: 'uniform_field',
          topicLabel: 'Bài 18: Điện trường đều & Chuyển động hạt',
          bookRef: 'Dựa vào nội dung Bài 18 (SGK Vật lý 11 KNTT, Mục II & III - Điện trường đều; SGV tr. 79-80): $E = \\dfrac{U}{d}$; electron mang điện âm bay vuông góc đường sức bị hút về bản dương theo quỹ đạo parabol.',
          maxHp: 100,
          shields: 1,
          defaultParams: { topSign: 1, U: 100 },
          controls: [
            {
              key: 'topSign',
              type: 'toggle',
              label: 'Cực hai bản tụ',
              options: [
                { val: 1, label: 'Trên (+) / Dưới (−)' },
                { val: -1, label: 'Trên (−) / Dưới (+)' }
              ]
            },
            { key: 'U', type: 'slider', label: 'Hiệu điện thế $U$', min: 50, max: 300, step: 5, unit: 'V' }
          ],
          scanPrompt: 'Với bản trên $(+)$, $U = 100\\text{ V}$, tia electron lệch hướng nào?',
          scanCards: [
            { text: 'Uốn cong lên: $+1{,}0\\text{ cm}$', isObjective: true },
            { text: 'Uốn cong xuống: $-1{,}0\\text{ cm}$', isObjective: false },
            { text: 'Bay thẳng ngang: $0{,}0\\text{ cm}$', isObjective: false }
          ],
          poePrompt: 'Bia xanh nằm ở phía TRÊN. Cần chỉnh cực và hiệu điện thế $U$ thế nào để tia electron lọt vào vòng bia?',
          poeOptions: ['Đặt bản trên $(+)$, tăng $U$ để tia uốn cong lọt vòng bia', 'Đặt bản trên $(-)$, giảm $U$ xuống mức thấp nhất', 'Giữ nguyên $U$ vì $U$ không đổi độ lệch tia'],
          poeCorrect: 0,
          requireParams: (p) => p.topSign === 1 && p.U >= 155 && p.U <= 265,
          craftAmmoText: (p) => `Bản trên $(+)$, $U = ${p.U}\\text{ V}$: tia $e^-$ uốn cong lọt vào vòng bia`,
          sidekickTrap: {
            quote: '“Đặt bản trên Âm $(-)$ để đường sức đẩy electron bay lên trúng bia!”',
            consequence: 'Electron bị hút lệch xuống đáy tụ (−25 HP).'
          },
          correctLawId: 'work_parabola',
          bossTaunt: {
            quote: '“Đường sức hướng từ $(+)$ sang $(-)$, sao lại đặt bản Dương ở trên để kéo electron lên?”',
            question: 'Khẳng định nào đúng về chuyển động của electron trong tụ phẳng?',
            options: [
              'Electron mang điện âm nên chịu lực ngược chiều $\\overrightarrow{E}$, uốn về bản Dương $(+)$.',
              'Electron bay theo quỹ đạo tròn đều hướng về phía bản Âm $(-)$.',
              'Độ lệch của chùm electron tỉ lệ nghịch với hiệu điện thế $U$.'
            ],
            correctIdx: 0
          },
          scaffolding: [
            'Mức 1: Bia ở phía TRÊN. Electron mang dấu âm sẽ bị hút về bản nào?',
            'Mức 2: Chọn Bản trên $(+)$ và tăng dần $U$ sao cho tia electron uốn cong lọt qua vòng bia xanh.',
            'Mức 3: Công thức: $y = \\dfrac{|q|UL^2}{2mdv_0^2}$.'
          ],
          intro: {
            poePrompt: 'Bia nằm ở phía TRÊN. Electron mang điện âm $(-)$, vậy cần đặt bản nào mang điện DƯƠNG $(+)$ để hút tia bay lên lọt vòng bia?',
            poeOptions: ['Đặt bản trên $(+)$ và tăng $U$ để tia lọt vòng bia', 'Đặt bản trên $(-)$ để đẩy electron xuống', 'Giữ nguyên $U = 50\\text{ V}$ vì $U$ không làm lệch tia'],
            tauntQuote: '“Quan sát tia sáng electron trong tụ điện: vì sao nó uốn cong về phía bản màu đỏ $(+)$?”',
            tauntQuestion: 'Chọn giải thích đơn giản đúng bản chất:',
            tauntOptions: [
              'Electron mang điện âm nên bị bản Dương $(+)$ hút, hiệu điện thế $U$ càng lớn tia lệch càng mạnh.',
              'Electron mang điện dương nên bị bản Âm $(-)$ hút lại.',
              'Electron luôn bay thẳng theo quán tính, không chịu tác dụng của hai bản.'
            ]
          }
        }
      ]
    },

    {
      id: 2,
      title: 'Màn 3: Tụ Điện',
      enemies: [
        {
          id: 'sophos_capacitor',
          name: 'Sư Tử Chúa Tể',
          topicId: 'capacitor',
          topicLabel: 'Bài 21: Tụ điện & Năng lượng tụ điện',
          bookRef: 'Dựa vào nội dung Bài 21 (SGK Vật lý 11 KNTT, Mục II & III - Điện dung và Năng lượng tụ điện; SGV tr. 91-93): ngắt $K$ giữ $Q$ không đổi ($W = \\dfrac{Q^2}{2C}$); đóng $K$ giữ $U$ không đổi ($W = \\dfrac{1}{2}CU^2$).',
          maxHp: 200,
          shields: 2,
          defaultParams: { kClosed: false, dScale: 1, epsilon: 1, lockedQ: 1000 },
          controls: [
            {
              key: 'kClosed',
              type: 'toggle',
              label: 'Khóa $K$',
              options: [
                { val: false, label: 'Ngắt K' },
                { val: true, label: 'Đóng K' }
              ]
            },
            { key: 'dScale', type: 'slider', label: 'Khoảng cách $d$', min: 1, max: 2, step: 0.1, unit: '$d_0$' },
            {
              key: 'epsilon',
              type: 'toggle',
              label: 'Điện môi $\\varepsilon$',
              options: [
                { val: 1, label: 'Không khí: 1' },
                { val: 2, label: 'Thủy tinh: 2' }
              ]
            }
          ],
          scanPrompt: 'Khi đang Ngắt $K$, bộ thông số đo tụ điện nào chính xác?',
          scanCards: [
            { text: '$C = 10{,}0\\text{ nF} \\;|\\; Q = 1000\\text{ nC} \\;|\\; U = 100\\text{ V} \\;|\\; W = 50\\,\\mu\\text{J}$', isObjective: true },
            { text: '$C = 20{,}0\\text{ nF} \\;|\\; Q = 1000\\text{ nC} \\;|\\; U = 200\\text{ V} \\;|\\; W = 50\\,\\mu\\text{J}$', isObjective: false },
            { text: '$C = 10{,}0\\text{ nF} \\;|\\; Q = 500\\text{ nC} \\;|\\; U = 100\\text{ V} \\;|\\; W = 100\\,\\mu\\text{J}$', isObjective: false }
          ],
          poePrompt: 'Khi NGẮT $K$ ($Q = \\text{const}$), kéo $d$ tăng gấp $2$ thì năng lượng tụ $W$ thay đổi thế nào?',
          poeOptions: ['Tăng gấp $2$ lần do $W = \\dfrac{Q^2}{2C}$', 'Giảm một nửa do $C$ giảm một nửa', 'Giữ nguyên không thay đổi'],
          poeCorrect: 0,
          requireParams: (p) => p.kClosed === false && (Math.abs(p.dScale - 1) >= 0.15 || p.epsilon !== 1),
          craftAmmoText: (p) => `Ngắt $K$, $d = ${p.dScale}\\,d_0$, $\\varepsilon = ${p.epsilon}$: $C = ${((p.epsilon * 10) / p.dScale).toFixed(1)}\\text{ nF}$`,
          sidekickTrap: {
            quote: '“Ngắt nguồn rồi, kéo bản tụ ra xa cho điện dung giảm để tụ bớt năng lượng!”',
            consequence: 'Hiệu điện thế tăng vọt gây phóng điện (−25 HP).'
          },
          correctLawId: 'cap_q',
          bossTaunt: {
            quote: '“Điện dung $C$ giảm một nửa mà năng lượng tụ lại tăng gấp đôi là vô lý!”',
            question: 'Giải thích nào đúng khi khóa $K$ đang NGẮT?',
            options: [
              '$Q$ không đổi, $C$ giảm $2$ nên $U$ và $W = \\dfrac{Q^2}{2C}$ đều tăng gấp $2$.',
              'Ngắt $K$ giữ $U$ không đổi nên $W = \\dfrac{1}{2}CU^2$ giảm đi một nửa.',
              'Kéo hai bản ra xa làm điện tích $Q$ tự thoát ra ngoài.'
            ],
            correctIdx: 0
          },
          enrage: {
            title: 'BƯỚC CUỐI: ĐỔI TRẠNG THÁI ĐÓNG K',
            prompt: 'Chuyển sang ĐÓNG $K$ và chèn Thủy tinh ($\\varepsilon = 2$) rồi quan sát thí nghiệm để hoàn tất.',
            requireParams: (p) => p.kClosed === true && p.epsilon === 2,
            correctLawId: 'cap_u',
            craftAmmoText: () => 'Đóng $K$, $\\varepsilon = 2$: $C$ tăng $2$, $Q$ và $W$ tăng $2$',
            finisherQuestion: 'Khi ĐÓNG $K$ ($U = \\text{const}$) và chèn thủy tinh $\\varepsilon = 2$, vì sao năng lượng tụ tăng?',
            finisherOptions: [
              '$U$ không đổi, $C$ tăng $2$ nên $Q = CU$ và $W = \\dfrac{1}{2}CU^2$ đều tăng $2$.',
              'Đóng $K$ giữ $Q$ không đổi nên $W = \\dfrac{Q^2}{2C}$ giảm một nửa.',
              'Chèn điện môi $\\varepsilon = 2$ làm hiệu điện thế nguồn giảm một nửa.'
            ],
            finisherCorrectIdx: 0
          },
          scaffolding: [
            'Mức 1: Ngắt $K$ giữ $Q$ không đổi; Đóng $K$ giữ $U$ không đổi.',
            'Mức 2: Bước 2 chọn Ngắt $K$ + $d = 2d_0$. Bước cuối chọn Đóng $K$ + Thủy tinh.',
            'Mức 3: Dùng $W = \\dfrac{Q^2}{2C}$ khi $Q = \\text{const}$; dùng $W = \\dfrac{1}{2}CU^2$ khi $U = \\text{const}$.'
          ],
          intro: {
            poePrompt: 'Khi NGẮT khóa $K$ rồi kéo hai bản tụ ra xa ($d = 2d_0$), quan sát đồng hồ điện áp $U$ và năng lượng $W$ thay đổi thế nào?',
            poeOptions: ['Kéo ra xa làm $U$ và năng lượng $W$ tăng lên', 'Kéo ra xa làm điện tích $Q$ bị mất hết', 'Chèn thủy tinh làm điện dung $C$ giảm xuống'],
            tauntQuote: '“Sau khi ngắt nguồn điện (Ngắt $K$), lượng điện tích $Q$ trên hai bản tụ có bị mất khi dịch chuyển bản tụ không?”',
            tauntQuestion: 'Chọn nhận xét đúng từ bảng thông số đo:',
            tauntOptions: [
              'Không đổi — vì mạch hở nên điện tích $Q$ được giữ nguyên trên hai bản tụ.',
              'Tự động tăng gấp đôi khi kéo hai bản ra xa.',
              'Thoát hết ra không khí ngay khi ngắt khóa $K$.'
            ],
            enragePrompt: 'Chuyển sang ĐÓNG $K$ và chèn Thủy tinh ($\\varepsilon = 2$) để thấy sự khác biệt khi nối nguồn.',
            finisherQuestion: 'Khi ĐÓNG $K$ (nối với nguồn điện), đại lượng nào trên bảng đo luôn giữ không đổi?',
            finisherOptions: [
              'Hiệu điện thế $U$ giữ không đổi bằng điện áp nguồn ($100\\text{ V}$).',
              'Điện dung $C$ luôn giữ nguyên không đổi.',
              'Điện tích $Q$ không đổi dù chèn thêm thủy tinh.'
            ]
          }
        }
      ]
    }
  ];

  window.ELECTRO_DATA = {
    LAW_CARDS,
    DUNGEONS
  };
})();
