package com.netzwerk.vocab.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
        name = "vocab_words",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_vocab_chapter_word",
                columnNames = {"chapter_id", "german_word"}
        )
)
public class VocabWord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chapter_id", nullable = false)
    private Chapter chapter;

    @Column(name = "german_word", nullable = false, length = 255)
    private String germanWord;

    @Column(length = 255)
    private String article;

    @Column(name = "plural_form", length = 255)
    private String pluralForm;

    @Enumerated(EnumType.STRING)
    @Column(name = "part_of_speech", nullable = false, length = 50)
    private PartOfSpeech partOfSpeech;

    @Column(name = "verb_forms", length = 255)
    private String verbForms;

    @Column(name = "english_meaning", nullable = false, length = 500)
    private String englishMeaning;

    @Column(name = "example_de", length = 500)
    private String exampleDe;

    @Column(name = "example_en", length = 500)
    private String exampleEn;

    @Column(name = "is_custom", nullable = false)
    private boolean isCustom = false;

    public VocabWord() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Chapter getChapter() {
        return chapter;
    }

    public void setChapter(Chapter chapter) {
        this.chapter = chapter;
    }

    public String getGermanWord() {
        return germanWord;
    }

    public void setGermanWord(String germanWord) {
        this.germanWord = germanWord;
    }

    public String getArticle() {
        return article;
    }

    public void setArticle(String article) {
        this.article = article;
    }

    public String getPluralForm() {
        return pluralForm;
    }

    public void setPluralForm(String pluralForm) {
        this.pluralForm = pluralForm;
    }

    public PartOfSpeech getPartOfSpeech() {
        return partOfSpeech;
    }

    public void setPartOfSpeech(PartOfSpeech partOfSpeech) {
        this.partOfSpeech = partOfSpeech;
    }

    public String getVerbForms() {
        return verbForms;
    }

    public void setVerbForms(String verbForms) {
        this.verbForms = verbForms;
    }

    public String getEnglishMeaning() {
        return englishMeaning;
    }

    public void setEnglishMeaning(String englishMeaning) {
        this.englishMeaning = englishMeaning;
    }

    public String getExampleDe() {
        return exampleDe;
    }

    public void setExampleDe(String exampleDe) {
        this.exampleDe = exampleDe;
    }

    public String getExampleEn() {
        return exampleEn;
    }

    public void setExampleEn(String exampleEn) {
        this.exampleEn = exampleEn;
    }

    public boolean isCustom() {
        return isCustom;
    }

    public void setCustom(boolean custom) {
        isCustom = custom;
    }
}
