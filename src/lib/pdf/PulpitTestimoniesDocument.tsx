import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import * as React from "react";
import type { PulpitTestimonyItem } from "@/lib/pdf/pulpit-helpers";
import { formatAudioDuration } from "@/lib/validators/testimony-audio";

export interface PulpitTestimoniesDocumentProps {
  testimonies: PulpitTestimonyItem[];
  serviceDateLabel: string;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 42,
    paddingBottom: 56,
    paddingHorizontal: 42,
    backgroundColor: "#ffffff",
    color: "#111827",
    fontFamily: "Helvetica",
  },
  header: {
    borderBottomWidth: 2,
    borderBottomColor: "#0b1d3a",
    paddingBottom: 12,
    marginBottom: 18,
  },
  denomination: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    letterSpacing: 1.4,
    color: "#475569",
    marginBottom: 2,
  },
  parishTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
    color: "#0b1d3a",
    marginBottom: 2,
  },
  address: {
    fontSize: 9.5,
    color: "#475569",
    marginBottom: 10,
  },
  documentTitle: {
    fontFamily: "Times-Bold",
    fontSize: 19,
    color: "#0b1d3a",
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  metaText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10.5,
    color: "#16325c",
  },
  pulpitNotice: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    letterSpacing: 0.8,
    color: "#8b1e2d",
  },
  card: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderLeftWidth: 4,
    borderLeftColor: "#c59b27",
    borderRadius: 4,
    backgroundColor: "#faf9f6",
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  cardMetaLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  indexLabel: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10.5,
    color: "#0b1d3a",
  },
  categoryLabel: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: "#705103",
    textTransform: "uppercase",
  },
  voiceTag: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    color: "#16325c",
    letterSpacing: 0.5,
  },
  serviceOnlyTag: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    color: "#8b1e2d",
    letterSpacing: 0.5,
  },
  headline: {
    fontFamily: "Times-Bold",
    fontSize: 15,
    lineHeight: 1.25,
    color: "#0b1d3a",
    marginBottom: 6,
  },
  body: {
    fontFamily: "Helvetica",
    fontSize: 13.5,
    lineHeight: 1.55,
    color: "#111827",
    marginBottom: 10,
  },
  attribution: {
    fontFamily: "Helvetica-Bold",
    fontSize: 12,
    color: "#0b1d3a",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 6,
  },
  emptyBox: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    padding: 18,
    borderRadius: 4,
  },
  emptyText: {
    fontSize: 13,
    color: "#475569",
  },
  footer: {
    position: "absolute",
    left: 42,
    right: 42,
    bottom: 24,
    borderTopWidth: 1,
    borderTopColor: "#cbd5e1",
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 9,
    color: "#475569",
  },
});

/**
 * Builds the root @react-pdf/renderer <Document> element directly typed as DocumentProps
 * for `pdf(...)` invocation inside the browser.
 */
export function createPulpitTestimoniesPdfElement({
  testimonies,
  serviceDateLabel,
}: PulpitTestimoniesDocumentProps): React.ReactElement<
  React.ComponentProps<typeof Document>
> {
  const countLabel = `${testimonies.length} ${
    testimonies.length === 1 ? "Testimony" : "Testimonies"
  }`;

  return (
    <Document
      title={`RCCG Mount Zion Parish - Sunday Service Pulpit Testimonies (${serviceDateLabel})`}
      author="RCCG Mount Zion Parish"
      subject="Sunday Thanksgiving Service Pulpit Testimonies"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.denomination}>
            THE REDEEMED CHRISTIAN CHURCH OF GOD
          </Text>
          <Text style={styles.parishTitle}>
            MOUNT ZION PARISH (AREA 15, ZONE 3, LP 44)
          </Text>
          <Text style={styles.address}>
            45 Yetunde Brown Street, Ifako, Gbagada, Lagos
          </Text>
          <Text style={styles.documentTitle}>
            SUNDAY SERVICE PULPIT TESTIMONIES
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              {serviceDateLabel} • {countLabel}
            </Text>
            <Text style={styles.pulpitNotice}>FOR PULPIT READING ONLY</Text>
          </View>
        </View>

        {testimonies.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              No service-consented testimonies were included in this export.
            </Text>
          </View>
        ) : (
          testimonies.map((item, index) => {
            const safeDisplayName = item.is_anonymous
              ? "Anonymous Member"
              : item.display_name;

            return (
              <View key={item.id} style={styles.card} wrap={false}>
                <View style={styles.cardTopRow}>
                  <View style={styles.cardMetaLeft}>
                    <Text style={styles.indexLabel}>#{index + 1}</Text>
                    <Text style={styles.categoryLabel}>{item.category}</Text>
                    {item.submission_type === "audio" ||
                    item.submission_type === "both" ? (
                      <Text style={styles.voiceTag}>
                        {item.audio_duration_seconds
                          ? `VOICE TESTIMONY (${formatAudioDuration(item.audio_duration_seconds)})`
                          : "VOICE TESTIMONY"}
                      </Text>
                    ) : null}
                  </View>
                  {!item.consent_publish_online ? (
                    <Text style={styles.serviceOnlyTag}>
                      SERVICE ONLY (NOT ONLINE)
                    </Text>
                  ) : null}
                </View>

                <Text style={styles.headline}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.attribution}>
                  Testifier: {safeDisplayName}
                </Text>
              </View>
            );
          })
        )}

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            RCCG Mount Zion Parish — Pulpit Copy
          </Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

/**
 * React PDF component representing the large-print A4 Sunday service Pulpit Testimonies sheet.
 */
export function PulpitTestimoniesDocument(
  props: PulpitTestimoniesDocumentProps
) {
  return createPulpitTestimoniesPdfElement(props);
}
