"use client";

import React from "react";
import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";
import { saveAs } from "file-saver";

const styles = StyleSheet.create({
  page: {
    paddingTop: 42,
    paddingBottom: 42,
    paddingHorizontal: 46,
    fontFamily: "Helvetica",
    fontSize: 10.5,
    lineHeight: 1.5,
    color: "#111827",
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 10,
    marginBottom: 16,
  },
  title: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#0F172A",
  },
  subtitle: {
    fontSize: 9.5,
    color: "#475569",
    marginTop: 4,
  },
  paragraph: {
    fontSize: 10.5,
    lineHeight: 1.55,
    color: "#1E293B",
    marginBottom: 10,
  },
});

export async function downloadTextAsPdf({
  title,
  subtitle,
  body,
  filename,
}: {
  title: string;
  subtitle?: string;
  body: string;
  filename: string;
}) {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const doc = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(
        View,
        { style: styles.header },
        React.createElement(Text, { style: styles.title }, title),
        subtitle ? React.createElement(Text, { style: styles.subtitle }, subtitle) : null
      ),
      ...paragraphs.map((para, idx) =>
        React.createElement(Text, { key: idx, style: styles.paragraph }, para)
      )
    )
  );

  const blob = await pdf(doc).toBlob();
  const safeName = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  saveAs(blob, safeName);
}
