# SMS-WORKFLOW

SMS automation pipeline for handling structured, multi-step text conversations — used as a building block in Spadechat's missed-call text-back and lead-qualification flows.

## What it does
Manages stateful SMS conversations with customers: receives inbound messages via Twilio, routes them through a workflow engine that tracks where each customer is in a defined flow (e.g. greet → ask intent → collect info → hand off to AI agent or human), and sends the appropriate next message.

## Stack
Node.js · Twilio · Supabase for conversation state · webhook-driven event handling

## Why it exists
Pure LLM agents handle open-ended conversation well but are unreliable when you need a deterministic flow with required fields (name, callback number, service requested). This workflow layer sits in front of the LLM and guarantees the structured data gets collected before handing off.
