export interface ParishDepartment {
  name: string;
  focus: string;
  description: string;
  cadence: string;
}

export const PARISH_DEPARTMENTS: readonly ParishDepartment[] = [
  {
    name: "Choir",
    focus: "Worship & Music",
    description:
      "Leads the congregation into reverent, Spirit-filled praise and worship during Sunday and midweek services.",
    cadence: "Weekly rehearsals & Sunday ministrations",
  },
  {
    name: "Youth Ministry",
    focus: "Young Adults & Campus",
    description:
      "Equips young adults to grow in scripture, purposeful leadership, career excellence, and godly community.",
    cadence: "Youth fellowships & monthly hangouts",
  },
  {
    name: "Children's Church",
    focus: "Next Generation",
    description:
      "Nurtures children in foundational Bible truths, memory verses, character formation, and joyful worship.",
    cadence: "Every Regular Sunday during services",
  },
  {
    name: "Prayer Warriors",
    focus: "Intercession",
    description:
      "Stands in the gap in fervent intercession for the parish, families, our nation, and congregational prayer petitions.",
    cadence: "Pre-service intercession & prayer vigils",
  },
  {
    name: "Women Fellowship",
    focus: "Good Women",
    description:
      "Strengthens sisters in Christ through prayer, mentoring, godly home building, and compassionate community support.",
    cadence: "Monthly fellowship & annual programmes",
  },
  {
    name: "Men Fellowship",
    focus: "Men of Valor",
    description:
      "Builds faithful men of integrity, spiritual leadership, family stewardship, and mutual accountability.",
    cadence: "Monthly men's fellowship & outreach",
  },
  {
    name: "Evangelism",
    focus: "Outreach & Follow-Up",
    description:
      "Shares the gospel across Ifako, Gbagada, and surrounding neighborhoods while nurturing new converts.",
    cadence: "Regular neighborhood outreach & follow-up",
  },
  {
    name: "Technical/Media Team",
    focus: "Audio, Video & Digital",
    description:
      "Manages sanctuary sound, projection, livestream transmissions, photography, and digital parish archives.",
    cadence: "All Sunday, midweek & special services",
  },
  {
    name: "Ushering",
    focus: "Sanctuary Hospitality",
    description:
      "Welcomes worshippers warmly, maintains reverent order in the sanctuary, and assists guests and families.",
    cadence: "All Sunday & midweek worship services",
  },
  {
    name: "Workers In Training",
    focus: "Discipleship & Preparation",
    description:
      "Prepares baptized members for consecrated kingdom service through foundational doctrine and practical ministry training.",
    cadence: "Structured training cycles & Sunday classes",
  },
  {
    name: "Welfare Department",
    focus: "Care & Benevolence",
    description:
      "Demonstrates Christ's love through practical support, hospitality, visitation, and member care initiatives.",
    cadence: "Ongoing parish benevolence & visits",
  },
] as const;

export const JOINING_STEPS = [
  {
    step: "Step 1",
    title: "Attend Believers' Class & Membership Orientation",
    description:
      "Complete our foundational classes to establish your walk with Christ and learn the vision and core values of RCCG Mount Zion Parish.",
  },
  {
    step: "Step 2",
    title: "Enrol in Workers In Training",
    description:
      "Join the Workers In Training program to be grounded in Christian stewardship, holiness, and spiritual gifts before stepping into active service.",
  },
  {
    step: "Step 3",
    title: "Connect With Your Desired Ministry Team",
    description:
      "Reach out through our contact form or speak with an usher after Sunday service to shadow a department and begin serving.",
  },
] as const;
