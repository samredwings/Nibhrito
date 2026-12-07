package com.example.pdfbridge

import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper

class BengaliPdfExtractorModule(
    private val context: ReactApplicationContext
) : ReactContextBaseJavaModule(context) {
    override fun getName(): String = "BengaliPdfExtractor"

    @ReactMethod
    fun extractText(uriString: String, promise: Promise) {
        Thread {
            try {
                PDFBoxResourceLoader.init(context)
                val uri = Uri.parse(uriString)
                val input = context.contentResolver.openInputStream(uri)
                    ?: throw IllegalStateException("Unable to open the selected PDF")
                input.use { stream ->
                    PDDocument.load(stream).use { document ->
                        val stripper = PDFTextStripper().apply { sortByPosition = true }
                        promise.resolve(stripper.getText(document) ?: "")
                    }
                }
            } catch (error: Exception) {
                promise.reject("BENGALI_PDF_EXTRACTION_FAILED", error.message, error)
            }
        }.start()
    }
}
