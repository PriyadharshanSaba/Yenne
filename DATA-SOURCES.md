# Where the data comes from

Everything Yenne knows, country by country.

Last collected on **2026-12-26**: OpenStreetMap planet file of 2026-12-21 (New Zealand 2026-12-26); Overture release 2026-12-16.0; government lists of the same day.

`python3 -m pipeline.refresh` collects it again and rewrites the line above. [README.md](README.md) says how.

All of it is stored in `data/yenne.sqlite`. Each store there has a `source`: `osm`, `overture`, `official` (a government list), `nearby` (named as a landmark in a neighbour's address) or `added` (someone told us). `docs/data/` is only a copy cut up for phones.

## How far to trust the opening hours

- Most government and news sites could not be opened during the research. The rules below come mainly from **search results and summaries of these pages, not from reading the legal texts in full**. Open the link before relying on a rule.
- **Strong**: an official source, or several that agree. **Moderate**: one decent source, or an older one. **Weak**: thin or conflicting. **None found**: a cautious guess, and the app says so.
- Where sources disagree, the narrower hours are used.
- The hours themselves are in `data/regions/<country>.json`, next to the same confidence and note. Change them there, then update this file.

## Used for every country

| Source | What we take | Version | Licence |
| --- | --- | --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Stores, names, addresses, opening hours | see above | ODbL 1.0 |
| [Overture Maps](https://overturemaps.org), places | Stores that OpenStreetMap lacks | see above | CDLA Permissive 2.0 |
| Overture Maps, divisions | Borders of countries (simplified, about 2 km wide), and borders and names of states, cities and neighbourhoods | see above | ODbL 1.0 |
| World Magnetic Model 2025 | Compass correction, fitted for mid-2027 | WMM2025 | public domain |

The ODbL asks two things: credit OpenStreetMap (the app's footer does), and offer a database made from it under the same licence. So anyone may ask for or reuse `data/yenne.sqlite` under the ODbL.

## India

| What | Source |
| --- | --- |
| Stores, whole country | OpenStreetMap, from [Geofabrik](https://download.geofabrik.de/asia/india.html) when refreshed. Overture places |
| Tamil Nadu | TASMAC's own list, through [tasmac-ledger](https://github.com/reclaimchennai/tasmac-ledger) (MIT, notice in `data/TASMAC-LICENSE`). Nothing else is used there |
| Chhattisgarh | CSMCL's list, [excise.cg.nic.in](https://excise.cg.nic.in). Localities only, so positions are approximate |
| Kerala | Bevco's outlet list, [bevco.in](https://bevco.in), through a copy in [bevco-app](https://github.com/sebukurian555/bevco-app). We found no licence there, and nobody promises to keep it current |
| Karnataka | OpenStreetMap and Overture, plus landmarks checked by hand (`data/nearby-shops.json`) |
| Told by people | `data/added-shops.json` |
| Hours | OpenStreetMap for about 1 store in 100. Otherwise the state's permitted hours |

No sale in Bihar, Gujarat, Nagaland and Mizoram. National dry days: 26 January, 15 August, 2 October ([Business Today](https://www.businesstoday.in/india/story/dry-days-list-planning-a-night-out-heres-when-liquor-shops-bars-may-remain-closed-across-india-in-2027-575456-2026-12-24)). Kerala: also the 1st of every month, so both 1 and 2 October ([Onmanorama](https://onmanorama.com/news/kerala/2024/09/30/dry-day-kerala-october-1-2.html)). Dry days that states announce each year (elections, lunar festivals) are **not** covered.

| State | Confidence | What we know | Read |
| --- | --- | --- | --- |
| Andaman and Nicobar Islands | None found: a guess | Only single shop listings (8:30-20:00). | no link kept |
| Andhra Pradesh | Strong | 2024 retail rules, several reports. | [report on opening hours](https://www.deccanchronicle.com/southern-states/andhra-pradesh/ap-extends-liquor-sale-hours-for-new-year-celebrations-1927099), [2024 policy](https://telanganatoday.com/andhra-pradesh-notifies-new-liquor-policy-to-allow-private-retailers) |
| Arunachal Pradesh | None found: a guess | One shop listing (11-22). | no link kept |
| Assam | Strong | State excise site, OFF shops. | [excise department](https://excise.assam.gov.in/frontimpotentdata/opening-and-closing-time-of-imfl-and-country-spirit-shops-0) |
| Chandigarh | Moderate | The Tribune on the 2025-26 policy. | [The Tribune](https://www.tribuneindia.com/news/chandigarh/in-new-excise-policy-pay-less-for-liquor-in-chandigarh-bars-to-be-open-till-3-am-484168) |
| Chhattisgarh | Moderate | State reports. Closed on Guru Ghasidas Jayanti. | [report on the state's policy](https://www.deccanherald.com/india/chhattisgarh/new-liquor-excise-policy-in-chhattisgarh-all-you-need-to-know-3144013) |
| Dadra and Nagar Haveli and Daman and Diu | None found: a guess | Shop listings disagree (9-21, 11-20). | no link kept |
| Delhi | Strong | July 2026 report on government vends. | [report on opening hours](https://www.indiatvnews.com/news/india/delhi-liquor-wine-and-beer-shops-to-remain-open-till-10-pm-delhi-government-order-640257), [dry days](https://excise.delhi.gov.in/sites/default/files/Excise/circulars-orders/drydayorder_2026.pdf) |
| Goa | Moderate | Excise Rule 99 for packed bottles. Many pay to stay open until about 22:00. | [Excise Duty Rules, rule 99](https://www.legitquest.com/act/goa-daman-and-diu-excise-duty-rules-1964/E4E5) |
| Haryana | Moderate | 2025-27 policy lets town vends stay open far later. Villages close at 22:00 in winter, so that is used. | [2025-27 policy](https://www.chinimandi.com/wp-content/uploads/2025/06/Haryana-excise-policy-for-the-year-2025–27.pdf) |
| Himachal Pradesh | Moderate | 2021-22 policy. A later notification says 9-24, and the 2026-27 policy allows relaxing it. | [2021-22 policy](https://www.hptax.gov.in/public/setpdf/Excise%20Policy%202021_22.pdf), [2026-27 policy](https://www.hptax.gov.in/public/setpdf/Excise%20Policy%202026_27.pdf) |
| Jammu and Kashmir | Weak | No uniform hours. A 2016 order for Jammu said 9-21:30. | [2016 order for Jammu](https://www.crosstownnews.in/post/3552/new-timing-of-wine-shops-liquor-bars-in-jammu-division-.html) |
| Jharkhand | Strong | 2025 policy. | [report on the 2025 policy](https://thephotonnews.com/jharkhand-liquor-shop-timing-lottery-2025/) |
| Karnataka | Strong | Excise department table, CL-2 licences. | [excise department](https://stateexcise.karnataka.gov.in/info-1/Business+Hours/en) |
| Kerala | Strong | Bevco hours. Closed on the 1st of every month. | [dry days on the 1st](https://www.dynamitenews.com/national/kerala-liquor-policy-2026-dry-day-retained-no-new-three-star-bars), [closing time](https://www.onmanorama.com/news/kerala/2025/03/08/bevco-liquor-outlets-stay-beyond-actual-time.amp.html) |
| Ladakh | None found: a guess | Nothing found. | no link kept |
| Madhya Pradesh | Moderate | Policy gives 9:30 or 8:30 to 23:30, one source 10-23. The narrower is used. | [2026-27 policy](https://ddnews.gov.in/en/mp-cabinet-approves-excise-policy-for-2026-27-retains-ban-on-new-liquor-shops/) |
| Maharashtra | Moderate | 1969 rules say 10-22:30. A 2025 order says 22:00 outside the big cities. | [report on closing times](https://www.freepressjournal.in/amp/pune/pune-what-are-liquor-sale-cut-off-timings-for-christmas-new-years-eve) |
| Manipur | Weak | Partly dry. Sources disagree on what is allowed now. | no link kept |
| Meghalaya | Moderate | 2022 East Khasi Hills order. Closed on Sundays. | [East Khasi Hills order](https://www.syllad.com/new-business-timing-for-wine-stores-in-shillong/) |
| Odisha | Moderate | 2025-26 licence form. | [report on opening hours](https://kalingatv.com/state/liquor-shop-timings-extended-in-odisha-check-details-here/) |
| Puducherry | Weak | Shop listings (10-22, 8-23). | no link kept |
| Punjab | Strong | 2022 rules, repeated since. | [2022 rules](https://www.legitquest.com/act/punjab-liquor-license-third-amendment-rules-2022/BBDD) |
| Rajasthan | Strong | Longer hours have been proposed, not adopted. | [report on a proposed change](https://spiritz.in/alert/rajasthan-to-extend-liquor-vends-operation-hours-7664608) |
| Sikkim | None found: a guess | One shop listing (8-21). | no link kept |
| Tamil Nadu | Strong | TASMAC hours. Also closed on some festivals that move every year. | [12 to 22](https://www.dtnext.in/amp/story/news/tamilnadu/timings-changed-tasmac-to-stay-open-from-12pm-till-10pm), [holidays](https://newstodaynet.com/2026/01/10/tasmac-shops-to-remain-closed-on-select-public-holidays/) |
| Telangana | Strong | 2025-27 notification. Greater Hyderabad may stay open until 23:00. | [2025-27 notification](https://deccanchronicle.com/southern-states/telangana/telangana-govt-issues-notification-for-allotment-of-liquor-shops-for-202527-1898597) |
| Tripura | None found: a guess | Nothing found. | no link kept |
| Uttar Pradesh | Strong | 2026-27 policy. | [report on opening hours](https://www.amarujala.com/lucknow/up-changes-to-liquor-shop-timings-sales-permitted-until-11-pm-on-these-four-days-check-the-order-2026-12-24) |
| Uttarakhand | Strong | Excise department's answer under the RTI Act, valid to 2028. Midnight within 10 km of the state border. | [Garhwal Post](https://garhwalpost.in/bar-liquor-shop-timings-to-remain-unchanged-till-2028-as-existing-excise-policy-is-extended/) |
| West Bengal | Moderate | Sources give 11-23 and 10-22. The overlap is used. | [guide citing the 2018 notification](https://fandbos.com/guides/west-bengal-dry-days) |

## Germany

| What | Source |
| --- | --- |
| Stores | OpenStreetMap, from [Geofabrik](https://download.geofabrik.de/europe/germany.html) when refreshed: supermarkets, drinks stores, liquor and wine shops, kiosks, convenience stores, petrol stations with a shop |
| Hours | OpenStreetMap for about 2 in 3 stores. For the rest, when at least 3 in 4 stores of the same brand, or of the same kind in that state, are open |
| City, neighbourhood | Overture divisions |

The states' shop closing laws mostly cap what the listed hours already respect, so they are not applied on top. What is applied:

| Rule | Confidence | Read |
| --- | --- | --- |
| Closed on public holidays, petrol stations excepted | Strong | [list for 2027](https://www.kalenderpedia.de/feiertage/feiertage-2027.html) |
| Closed from 14:00 on 24 December | Strong | [overview of all states](https://verkaufsoffenersonntagheute.com/ratgeber/heiligabend-oeffnungszeiten/), [closing times](https://laden-oeffnungszeiten.de/heiligabend-und-silvester-bis-wann-geschaefte-oeffnen/) |
| Closed from 14:00 on 31 December in Bremen, Hesse, Lower Saxony and Thuringia | Moderate | [opening times 2026](https://tieferpreis.de/ratgeber/94-oeffnungszeiten-weihnachten-silvester.html) |
| Shop closing laws by state | Background | [overview](https://lebensmittelpraxis.de/handel-aktuell/49603-ein-laender-ueberblick-ladenoeffnungszeiten-sind-ein-flickenteppich.html), [Bavaria](https://www.gesetze-bayern.de/Content/Document/BayLadSchlG-2) |

## New Zealand

| What | Source |
| --- | --- |
| Stores | OpenStreetMap, from [Geofabrik](https://download.geofabrik.de/australia-oceania/new-zealand.html) when refreshed. Bottle stores missing there: Overture places it is at least 80% sure of |
| Hours | OpenStreetMap for about 1 store in 3, otherwise the usual hours of similar stores. Always cut to the council's limits |
| Council borders | Overture divisions. A few of its names are garbled, so `boundary` in `data/regions/nz.json` keeps its spelling |

| National rule | Confidence | Read |
| --- | --- | --- |
| Off-licence sales from 7:00 to 23:00 unless the council says less. Only bottle stores, supermarkets and grocery stores may sell | Strong | [Sale and Supply of Alcohol Act 2012](https://www.legislation.govt.nz/act/public/2012/120/en/2017-03-01/), [off-licence manual](https://resources.alcohol.org.nz/alcohol-management-laws/administering-alcohol-law/off-licence-licensing-manual) |
| No sale on Good Friday, Easter Sunday and Christmas Day, nor before 13:00 on Anzac Day. The 2026 change only freed places where people drink on site | Strong | [Ministry of Justice](https://www.justice.govt.nz/about/news-and-media/news/changes-to-alcohol-sales-on-restricted-trading-days/), [2026 Act](https://www.legislation.govt.nz/act/public/2026/11/en/latest/) |
| No supermarket alcohol where a licensing trust has the monopoly: West Auckland, Invercargill, Mataura (Gore, Edendale, Wyndham, Tokanui) | Strong. The exact edge of West Auckland in Upper Harbour is approximate | [overview](https://en.wikipedia.org/wiki/Licensing_trust), [The Trusts](https://www.thetrusts.co.nz/faq), [Mataura order](https://www.legislation.govt.nz/regulation/public/1955/0187/latest/whole.html) |

| Council | Confidence | What we know | Read |
| --- | --- | --- | --- |
| Ashburton | Strong | 2017 policy. | [council](https://www.ashburtondc.govt.nz/services/environmental-health/alcohol/on,-off-and-club-licences) |
| Auckland | Strong | Local policy in force since December 2024. | [council](https://ourauckland.aucklandcouncil.govt.nz/media-centre/2026/july/one-year-on-hard-won-alcohol-policy-shows-promising-results/) |
| Carterton | Strong | Wairarapa policy, April 2025. Bottle stores from 9. | [council](https://cdc.govt.nz/local-alcohol-policy-2/) |
| Central Hawke's Bay | National limit | No local policy found, so the national limit of 7-23 is used. | [council](https://www.chbdc.govt.nz/services/alcohol-licensing/local-alcohol-policy/) |
| Christchurch | Strong | Policy adopted June 2025, hours from October 2025. | [council](https://ccc.govt.nz/the-council/plans-strategies-policies-and-bylaws/policies/health-policies/local-alcohol-policy) |
| Dunedin | Strong | Policy from 2019. A cut to 9-21 was under review in March 2026. | [policy](https://www.dunedin.govt.nz/__data/assets/pdf_file/0007/682891/Dunedins-Local-Alcohol-Policy.pdf), [2026 review](https://www.dunedin.govt.nz/__data/assets/pdf_file/0005/1286204/DCC-LAP-Council-Workshop-Presentation-11-03-2026.pdf) |
| Far North | Moderate | The council dropped its draft policy. | [NZ Herald](https://www.nzherald.co.nz/northland-age/news/legal-costs-scuttle-far-north-booze-battle/DFHA7GVT32BARRBP6I3I3U66VU/) |
| Gisborne | Moderate | Draft policy of 2024. | [2024 hearing](https://www.gdc.govt.nz/__data/assets/pdf_file/0027/74925/Agenda-Council-Local-Alcohol-Policy-Hearing-24-April-2024.pdf) |
| Gore | Strong | 2020 policy. | [council](https://www.goredc.govt.nz/services/alcohol-licensing/on-off-and-club-licences) |
| Hamilton | Strong | No local policy yet; one is being drafted (August 2026). | [council workshop, June 2026](https://hamilton.govt.nz/assets/Uploads/Documents/Agendas-and-minutes/Agendas/Council-Workshop-10-June-2026.pdf) |
| Hastings | Strong | Shortened in 2025. | [council](https://www.hastingsdc.govt.nz/home/article/1373/local-alcohol-policy-for-hastings-and-napier-adopted) |
| Hauraki | Strong | In force since August 2025. | [council](https://www.hauraki-dc.govt.nz/council/news?item=id:2u0crku8h1cxbywk8k5p) |
| Hurunui | Strong | In force since November 2023. | [council](https://www.hurunui.govt.nz/rrl/alcohol-licensing) |
| Invercargill | Moderate | Combined Southland policy. | [Southland's review](https://www.southlanddc.govt.nz/make-it-stick/under-review/local-alcohol-policy/) |
| Kaikōura | Weak | A draft of 2026 proposes 8-22. | [2026 proposal](https://www.kaikoura.govt.nz/repository/libraries/id:2i17fvyhr17q9scmy0d8/hierarchy/Council/LAP%202026/Local%20Alcohol%20Policy%202026%20Statement%20of%20Proposal%20Consultation%20Version.pdf) |
| Kāpiti Coast | Moderate | Policy still in development in 2025. | no link kept |
| Kawerau | Moderate | Joint Eastern Bay policy. | [Eastern Bay policy](https://www.kaweraudc.govt.nz/services/environmental-healthlicensing/alcohol-licensing/eastern-bay-plenty-local-alcohol-policy) |
| Lower Hutt | Moderate | 2024 consultation kept these hours. | [council](https://haveyoursay.huttcity.govt.nz/local-alcohol-policy-2024) |
| Mackenzie | Moderate | Joint policy with Timaru and Waimate. | [Timaru's joint policy](https://www.timaru.govt.nz/council/publications/policies/local-alcohol-policy) |
| Marlborough | Strong | In force since February 2026. | [council](https://www.marlborough.govt.nz/repository/libraries/id:2ifzri1o01cxbymxkvwz/hierarchy/documents/services/alcohol/alcohol-licences-local-alcohol-policy-list/Marlborough_Local_Alcohol_Policy_2025.pdf) |
| Masterton | Strong | Wairarapa policy, April 2025. Bottle stores from 9. | [Wairarapa policy](https://cdc.govt.nz/local-alcohol-policy-2/) |
| Napier | Moderate | Joint policy. Bottle stores from 9. | [policy](https://www.napier.govt.nz/assets/Document-Library/Policies/Local-Alcohol-Policy-WEB.pdf) |
| New Plymouth | Moderate | Older report on the joint policy. | no link kept |
| Ōpōtiki | Moderate | Joint Eastern Bay policy under appeal; the narrower of old and new for supermarkets. | [Eastern Bay policy](https://www.odc.govt.nz/our-services/alcohol-licensing/lap) |
| Porirua | Strong | Hours in force since January 2026. | [council](https://haveyoursay.poriruacity.govt.nz/local-alcohol-policy) |
| Rotorua | Strong | 2025 policy, renewed July 2026. | [council](https://www.rotorualakescouncil.nz/licensing-regulations/alcohol-licensing) |
| Selwyn | Moderate | A move to 22:00 was consulted on in 2024. | [council](https://yoursay.selwyn.govt.nz/local-alcohol-policy) |
| South Taranaki | Moderate | No local policy. | no link kept |
| South Wairarapa | Strong | Wairarapa policy, April 2025. Bottle stores from 9. | [council](https://swdc.govt.nz/consultation/wairarapa-local-alcohol-policy/) |
| Southland | Moderate | Council voted in March 2026 to keep these hours. | [council](https://www.southlanddc.govt.nz/make-it-stick/under-review/local-alcohol-policy/) |
| Stratford | Moderate | Older report on the joint policy. | no link kept |
| Tasman | Strong | Current policy; 21:00 is being discussed. | [council](https://www.tasman.govt.nz/my-council/key-documents/more/bylaws-and-regulations/local-alcohol-policy) |
| Taupō | Weak | No policy hours found. Single licences end at 22:00 and 22:30. | [licence decision](https://www.taupodc.govt.nz/repository/libraries/id:25026fn3317q9slqygym/hierarchy/Rules-regulations-and-licences/Alcohol-licensing/On-off-club/new-off-licence/new-off-licence-2019/2019-07-17-Taupo-Pak-n-Save-20_OF_0098_2019.pdf) |
| Tauranga | Strong | 2024 policy. | [2024 policy](https://www.tauranga.govt.nz/Portals/0/data/council/policies/files/local-alcohol-policy-2024.pdf) |
| Thames-Coromandel | Weak | From a 2023 comparison table that was hard to read. | [2023 comparison of councils](https://www.mpdc.govt.nz/filelink/fileman-files/CouncilDocuments/Policies/Alcohol/LAP-ResearchReport.pdf) |
| Timaru | Moderate | Joint policy with Mackenzie and Waimate. | [council](https://www.timaru.govt.nz/council/publications/policies/local-alcohol-policy) |
| Upper Hutt | Moderate | Policy only under consideration in 2025. | no link kept |
| Waikato | Strong | 2025 policy. | [2025 policy](https://www.waikatodistrict.govt.nz/docs/default-source/your-council/plans-policies-and-bylaws/policies/local-alcohol-policy.pdf?sfvrsn=8522bbc9_9) |
| Waimakariri | Moderate | From a Christchurch council paper, January 2025. | no link kept |
| Waimate | Moderate | Joint policy with Timaru and Mackenzie. | [Timaru's joint policy](https://www.timaru.govt.nz/council/publications/policies/local-alcohol-policy) |
| Waipā | Weak | From a 2023 comparison table that was hard to read. | [2023 comparison of councils](https://www.mpdc.govt.nz/filelink/fileman-files/CouncilDocuments/Policies/Alcohol/LAP-ResearchReport.pdf) |
| Wellington | Strong | No local policy as of April 2026. | [council briefing 2026](https://wellington.govt.nz/-/media/Your-council/meetings/Committees/Ta-Rauawa---Social-Cultural-and-Environment/LAP-councillor-briefing-8426) |
| Western Bay of Plenty | Moderate | Joint policy with Tauranga, 2015. | [joint policy](https://www.westernbay.govt.nz/repository/libraries/id:25p4fe6mo17q9stw0v5w/hierarchy/rules-regulations-licenses/bylaws-and-policies/documents/Adopted%20Local%20Alcohol%20Policy%20July%202015.pdf) |
| Whakatāne | Moderate | Joint Eastern Bay policy under appeal; the narrower of old and new for supermarkets. | [Eastern Bay policy](https://www.whakatane.govt.nz/services/environmental-healthlicensing/alcohol-licensing/eastern-bay-plenty-local-alcohol-policy) |
| Whanganui | Strong | 2025 policy. | [2025 policy](https://www.whanganui.govt.nz/files/assets/public/v/2/policies/2025-local-alcohol-policy.pdf) |
| Whangārei | Weak | A 9-21 limit was planned years ago; not found in force. | no link kept |

No council rule was found for these, so the national limit is used: Buller, Central Otago, Chatham Islands, Clutha, Grey, Horowhenua, Kaipara, Manawatū, Matamata-Piako, Nelson, Ōtorohanga, Palmerston North, Queenstown-Lakes, Rangitīkei, Ruapehu, South Waikato, Tararua, Wairoa, Waitaki, Waitomo, Westland.

## Adding a country or refreshing one

Add a section here with the same parts: stores, hours, rules, date, licence, confidence and links. Write down what could not be confirmed, not only what could.
